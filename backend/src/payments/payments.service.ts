import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentProvider, OrderStatus } from '@prisma/client';
import * as crypto from 'crypto';
import * as qs from 'qs';

@Injectable()
export class PaymentsService {
  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
  ) {}

  // Định dạng mã đơn hàng AGRI-YYMMDD-XXXX đồng bộ hoàn toàn với giao diện Website
  private formatOrderCode(orderId: string, createdAt?: Date | string): string {
    const d = createdAt ? new Date(createdAt) : new Date();
    const yy = String(d.getFullYear()).slice(-2);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const suffix = String(orderId).replace(/-/g, '').toUpperCase().slice(0, 4);
    return `AGRI-${yy}${mm}${dd}-${suffix}`;
  }

  /**
   * Tạo URL thanh toán VNPay hoặc xác nhận COD (Hỗ trợ Đa gian hàng / Tách nhiều đơn hàng)
   */
  async createPaymentUrl(
    userId: string,
    createPaymentDto: CreatePaymentDto,
    ipAddr: string,
  ) {
    // Thu thập toàn bộ danh sách mã đơn hàng cần thanh toán
    const targetOrderIds = Array.from(
      new Set([
        createPaymentDto.orderId,
        ...(createPaymentDto.orderIds || []),
      ]),
    ).filter(Boolean);

    // Truy vấn tất cả đơn hàng liên quan trong cơ sở dữ liệu
    const orders = await this.prisma.order.findMany({
      where: {
        id: { in: targetOrderIds },
      },
      include: { payment: true },
    });

    if (orders.length === 0 || orders.length !== targetOrderIds.length) {
      throw new NotFoundException('Một hoặc nhiều đơn hàng không tồn tại');
    }

    // Kiểm tra quyền sở hữu, trạng thái đơn và trạng thái thanh toán của từng đơn
    for (const ord of orders) {
      if (ord.userId !== userId) {
        throw new BadRequestException('Không có quyền thanh toán đơn hàng này');
      }
      if (
        ord.status === OrderStatus.CANCELLED ||
        ord.status === OrderStatus.COMPLETED
      ) {
        throw new BadRequestException(
          `Đơn hàng ${this.formatOrderCode(ord.id, ord.createdAt)} đã hủy hoặc đã hoàn thành, không thể thanh toán`,
        );
      }
      if (ord.payment && ord.payment.isSuccess) {
        throw new BadRequestException(
          `Đơn hàng ${ord.id} đã được thanh toán thành công từ trước`,
        );
      }
    }

    // 1. TRƯỜNG HỢP CHỌN COD (Thanh toán khi nhận hàng cho tất cả các đơn hàng con)
    if (createPaymentDto.provider === PaymentProvider.COD) {
      for (const ord of orders) {
        if (!ord.payment) {
          await this.prisma.payment.create({
            data: {
              orderId: ord.id,
              provider: PaymentProvider.COD,
              amount: ord.totalAmount,
              isSuccess: false, // Thanh toán khi nhận hàng nên mặc định false
            },
          });
        }
      }

      return {
        message:
          'Đã chọn phương thức thanh toán COD. Vui lòng thanh toán khi nhận hàng.',
        url: null,
      };
    }

    // 2. TRƯỜNG HỢP CHỌN VNPAY SANDBOX (Thanh toán gộp cho tất cả các đơn hàng con)
    if (createPaymentDto.provider === PaymentProvider.VNPAY) {
      const tmnCode = this.configService.get<string>('VNPAY_TMNCODE');
      const secretKey = this.configService.get<string>('VNPAY_HASHSECRET'); // mã bí mật để ký dữ liệu (không được tiết lộ ra ngoài)
      const vnpUrl = this.configService.get<string>('VNPAY_URL');
      const returnUrl = this.configService.get<string>('VNPAY_RETURN_URL');

      if (!tmnCode || !secretKey || !vnpUrl || !returnUrl) {
        throw new BadRequestException(
          'Hệ thống chưa cấu hình môi trường VNPay Sandbox trong file .env',
        );
      }

      // Đồng bộ mã đơn hiển thị trên cổng VNPay với mã đơn AGRI-YYMMDD-XXXX của website
      // Nếu mua gộp nhiều cửa hàng, tạo mã phiên thanh toán gộp AGRI-GOP-XXXXXX
      const txnRef =
        orders.length === 1
          ? this.formatOrderCode(orders[0].id, orders[0].createdAt)
          : `AGRI-GOP-${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 100)}`;

      // Tính tổng tiền thanh toán của tất cả các đơn hàng con
      const totalAmount = orders.reduce((sum, ord) => sum + ord.totalAmount, 0);

      // Tạo hoặc cập nhật bản ghi Payment với mã giao dịch txnRef cho từng đơn hàng
      for (const ord of orders) {
        if (!ord.payment) {
          await this.prisma.payment.create({
            data: {
              orderId: ord.id,
              transactionId: txnRef, // Dùng chung mã txnRef để đối soát đồng bộ khi VNPay phản hồi
              provider: PaymentProvider.VNPAY,
              amount: ord.totalAmount,
              isSuccess: false,
            },
          });
        } else {
          await this.prisma.payment.update({
            where: { orderId: ord.id },
            data: {
              transactionId: txnRef,
              provider: PaymentProvider.VNPAY,
            },
          });
        }
      }

      const date = new Date();
      const createDate = this.formatVNPayDate(date);

      // Các tham số cấu hình VNPay
      let vnp_Params: any = {
        vnp_Version: '2.1.0',
        vnp_Command: 'pay',
        vnp_TmnCode: tmnCode,
        vnp_Locale: 'vn',
        vnp_CurrCode: 'VND',
        vnp_TxnRef: txnRef,
        vnp_OrderInfo: `Thanh toan don hang ${txnRef}`,
        vnp_OrderType: 'other',
        vnp_Amount: Math.round(totalAmount * 100), // VNPay bắt buộc nhân 100
        vnp_ReturnUrl: returnUrl,
        vnp_IpAddr: ipAddr,
        vnp_CreateDate: createDate,
      };

      // VNPay yêu cầu phải sort params theo alphabet
      vnp_Params = this.sortObject(vnp_Params);

      // Ký dữ liệu
      const signData = qs.stringify(vnp_Params, { encode: false });
      const hmac = crypto.createHmac('sha512', secretKey);
      const signed = hmac.update(Buffer.from(signData, 'utf-8')).digest('hex');
      vnp_Params['vnp_SecureHash'] = signed;

      // Trả về URL để Frontend redirect sang cổng thanh toán của VNPay
      const finalUrl =
        vnpUrl + '?' + qs.stringify(vnp_Params, { encode: false });
      return { url: finalUrl };
    }

    throw new BadRequestException('Phương thức thanh toán không được hỗ trợ');
  }

  /**
   * VNPay Callback: Nhận kết quả thanh toán từ VNPay và cập nhật tất cả đơn hàng liên quan
   */
  async vnpayReturn(vnpayParams: any) {
    let vnp_Params = { ...vnpayParams };
    const secureHash = vnp_Params['vnp_SecureHash'];

    // Xóa hash ra khỏi data để chuẩn bị ký lại kiểm tra
    delete vnp_Params['vnp_SecureHash'];
    delete vnp_Params['vnp_SecureHashType'];

    vnp_Params = this.sortObject(vnp_Params);

    const secretKey = this.configService.get<string>('VNPAY_HASHSECRET');
    const signData = qs.stringify(vnp_Params, { encode: false });
    const hmac = crypto.createHmac('sha512', secretKey || '');
    const signed = hmac.update(Buffer.from(signData, 'utf-8')).digest('hex');

    // Kiểm tra tính toàn vẹn của dữ liệu (ngăn chặn hacker sửa URL)
    if (secureHash === signed) {
      const txnRef = vnp_Params['vnp_TxnRef'];
      const responseCode = vnp_Params['vnp_ResponseCode'];

      //  Tìm tất cả bản ghi Payment thuộc về phiên thanh toán này (theo transactionId hoặc orderId)
      const payments = await this.prisma.payment.findMany({
        where: {
          OR: [
            { transactionId: txnRef },
            { orderId: txnRef },
          ],
        },
        include: { order: { include: { items: true } } },
      });

      if (payments.length === 0) {
        return {
          code: '99',
          message: 'Không tìm thấy thông tin đơn hàng thanh toán',
          orderId: txnRef,
          orderIds: [],
        };
      }

      const orderIds = payments.map((p) => p.orderId);
      const firstOrderId = orderIds[0];

      // Đối chiếu số tiền VNPay phản hồi với tổng số tiền đơn hàng trong DB (tránh giả mạo số tiền)
      const returnedAmount = Number(vnp_Params['vnp_Amount']);
      const expectedAmount = payments.reduce(
        (sum, p) => sum + Number(p.amount || 0),
        0,
      );
      if (
        !Number.isNaN(returnedAmount) &&
        returnedAmount > 0 &&
        Math.abs(returnedAmount / 100 - expectedAmount) > 1
      ) {
        return {
          code: '04',
          message: 'Số tiền thanh toán không khớp với giá trị đơn hàng',
          orderId: firstOrderId,
          orderIds,
        };
      }

      if (responseCode === '00') {
        // Idempotency: Nếu khách F5 lại trang kết quả sau khi đã xác nhận thành công -> trả 00 luôn, không ghi đè trạng thái đơn
        const alreadyCompleted = payments.every((p) => p.isSuccess);
        if (alreadyCompleted) {
          return {
            code: '00',
            message: 'Thanh toán thành công',
            orderId: firstOrderId,
            orderIds,
          };
        }

        // Thanh toán thành công -> Cập nhật nguyên tử trong transaction, giữ nguyên txnRef để hỗ trợ F5 tra cứu lại
        await this.prisma.$transaction(async (tx) => {
          for (const p of payments) {
            const freshPayment = await tx.payment.findUnique({
              where: { id: p.id },
            });
            if (freshPayment && !freshPayment.isSuccess) {
              await tx.payment.update({
                where: { id: p.id },
                data: {
                  isSuccess: true,
                  // Giữ nguyên mã txnRef trong transactionId để F5 vnpay-return không bị mất bản ghi (lỗi 99)
                  transactionId: freshPayment.transactionId || txnRef,
                  paymentDate: new Date(),
                },
              });
            }

            // Chỉ chuyển đơn từ PENDING -> PACKING (không kéo ngược đơn đã SHIPPING / COMPLETED / CANCELLED)
            await tx.order.updateMany({
              where: { id: p.orderId, status: OrderStatus.PENDING },
              data: { status: OrderStatus.PACKING },
            });
          }
        });

        return {
          code: '00',
          message: 'Thanh toán thành công',
          orderId: firstOrderId,
          orderIds,
        };
      } else {
        // Thanh toán thất bại hoặc khách bấm Hủy trên cổng VNPay:
        // Dùng updateMany theo điều kiện status = PENDING trong transaction để chống hoàn kho 2 lần khi F5 hoặc gọi đồng thời
        await this.prisma.$transaction(async (tx) => {
          for (const p of payments) {
            const cancelled = await tx.order.updateMany({
              where: { id: p.orderId, status: OrderStatus.PENDING },
              data: { status: OrderStatus.CANCELLED },
            });

            // Chỉ hoàn tồn kho khi chính transaction này chuyển thành công từ PENDING -> CANCELLED
            if (cancelled.count > 0) {
              const items = await tx.orderItem.findMany({
                where: { orderId: p.orderId },
              });

              for (const item of items) {
                if (item.productBatchId) {
                  await tx.productBatch.update({
                    where: { id: item.productBatchId },
                    data: { quantity: { increment: item.quantity } },
                  });
                }
                await tx.product.update({
                  where: { id: item.productId },
                  data: { soldCount: { decrement: item.quantity } },
                });
              }
            }
          }
        });

        return {
          code: responseCode,
          message: 'Giao dịch bị hủy hoặc không thành công',
          orderId: firstOrderId,
          orderIds,
        };
      }
    } else {
      return { code: '97', message: 'Chữ ký không hợp lệ (Dữ liệu bị chỉnh sửa)' };
    }
  }

  // --- HÀM HELPER HỖ TRỢ VNPAY ---

  private sortObject(obj: any): any {
    const sorted: any = {};
    const str: string[] = [];
    let key;
    for (key in obj) {
      if (obj.hasOwnProperty(key)) {
        str.push(encodeURIComponent(key));
      }
    }
    str.sort();
    for (key = 0; key < str.length; key++) {
      sorted[str[key]] = encodeURIComponent(obj[str[key]]).replace(
        /%20/g,
        '+',
      );
    }
    return sorted;
  }

  private formatVNPayDate(date: Date) {
    const yyyy = date.getFullYear();
    const MM = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const HH = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return `${yyyy}${MM}${dd}${HH}${mm}${ss}`;
  }
}