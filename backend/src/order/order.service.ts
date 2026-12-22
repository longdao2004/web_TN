import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrderStatus } from '@prisma/client';
import { CreateOrderDto } from './dto/order.dto';
import { Role } from '../auth/role.enum';
import { ShippingService } from '../shipping/shipping.service';
import { parseStoreAddress } from '../shipping/store-region.helper';

@Injectable()
export class OrderService {
  constructor(
    private prisma: PrismaService,
    private shippingService: ShippingService,
  ) {}

  // Gắn tên người nhận & mã địa chỉ GHN vào chuỗi lưu trữ (lọc bỏ ký tự '||' từ input người dùng để chống chèn metadata giả)
  private buildStoredAddress(
    shippingAddress: string,
    receiverName?: string,
    toDistrictId?: number,
    toWardCode?: string,
  ) {
    let stored = (shippingAddress || '').replace(/\|\|/g, ' ').trim();
    const cleanName = (receiverName || '').replace(/\|\|/g, ' ').trim();
    if (cleanName) {
      stored += ` || [RECEIVER_NAME]:${cleanName}`;
    }
    if (toDistrictId && toWardCode) {
      stored += ` || [GHN_DEST]:${Number(toDistrictId)}|${String(toWardCode).trim()}`;
    }
    return stored;
  }

  // Lấy phần gốc địa chỉ (giữ [RECEIVER_NAME], [GHN_DEST], [GHN_CODE]), loại bỏ cờ hủy/nhắc
  private getCleanAddress(shippingAddress: string) {
    const parts = (shippingAddress || '').split(' || ');
    const kept = parts.filter(
      (part) =>
        !part.startsWith('[CANCEL_INFO]:') &&
        !part.startsWith('[ADMIN_REMIND]:'),
    );
    return kept.join(' || ');
  }

  // Bóc tách toàn bộ metadata (người nhận, mã GHN, hủy đơn, lời nhắc Admin) lưu kèm trong shippingAddress
  private parseCancelInfo(order: any) {
    if (!order) return order;
    const raw = order.shippingAddress || '';
    const segments = raw.split(' || ');
    const addressParts: string[] = [];

    let receiverName: string | null = null;
    let cancelledBy: string | null = null;
    let cancelReason: string | null = null;
    let adminRemind: string | null = null;
    let trackingCode: string | null = null;
    let ghnDistrictId: number | null = null;
    let ghnWardCode: string | null = null;

    for (const seg of segments) {
      if (seg.startsWith('[ADMIN_REMIND]:')) {
        adminRemind = seg.slice('[ADMIN_REMIND]:'.length).trim() || null;
      } else if (seg.startsWith('[CANCEL_INFO]:')) {
        const meta = seg.slice('[CANCEL_INFO]:'.length);
        const [role, ...reasonParts] = meta.split('|');
        cancelledBy = role || null;
        cancelReason = reasonParts.join('|') || null;
      } else if (seg.startsWith('[RECEIVER_NAME]:')) {
        receiverName = seg.slice('[RECEIVER_NAME]:'.length).trim() || null;
      } else if (seg.startsWith('[GHN_CODE]:')) {
        trackingCode = seg.slice('[GHN_CODE]:'.length).trim() || null;
      } else if (seg.startsWith('[GHN_DEST]:')) {
        const [dId, wCode] = seg.slice('[GHN_DEST]:'.length).split('|');
        ghnDistrictId = dId ? Number(dId) : null;
        ghnWardCode = wCode?.trim() || null;
      } else if (seg.trim()) {
        addressParts.push(seg.trim());
      }
    }

    return {
      ...order,
      shippingAddress: addressParts.join(' || '),
      receiverName: receiverName || order.user?.fullName || null,
      trackingCode,
      ghnDistrictId,
      ghnWardCode,
      cancelledBy,
      cancelReason,
      adminRemind,
    };
  }

  async createOrder(
    userId: string,
    dto: CreateOrderDto & { productId?: string; quantity?: number },
  ) {
    // ========================================================
    // TRƯỜNG HỢP 1: MUA NGAY (Trực tiếp từ trang chi tiết sản phẩm)
    // ========================================================
    if (dto.productId && dto.quantity) {
      const { productId, quantity } = dto;

      const product = await this.prisma.product.findUnique({
        where: { id: productId, deletedAt: null },
        include: {
          store: true,
          batches: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!product) throw new NotFoundException('Sản phẩm không tồn tại!');
      if (!product.isActive) {
        throw new BadRequestException('Sản phẩm này hiện đang tạm ngừng kinh doanh hoặc đang chờ duyệt!');
      }
      if (!product.store || product.store.deletedAt !== null) {
        throw new BadRequestException('Gian hàng này hiện đã ngừng kinh doanh!');
      }
      // Chặn chủ cửa hàng tự đặt mua sản phẩm của chính mình (chống buff đơn/đánh giá ảo)
      if (product.store.ownerId === userId) {
        throw new BadRequestException(
          'Bạn không thể tự đặt mua sản phẩm từ chính cửa hàng của mình!',
        );
      }
      const latestBatch = product.batches[0];
      if (!latestBatch) {
        throw new BadRequestException('Sản phẩm hiện chưa có lô hàng để bán!');
      }
      if (new Date(latestBatch.expiryDate).getTime() <= Date.now()) {
        throw new BadRequestException('Sản phẩm đã hết hạn sử dụng, không thể đặt hàng!');
      }
      if (latestBatch.quantity < quantity) {
        throw new BadRequestException('Sản phẩm không đủ số lượng trong kho!');
      }

      const price = latestBatch.price;
      const rawShippingFee = Number(dto.shippingFee) || 0;
      if (rawShippingFee < 0) {
        throw new BadRequestException('Phí vận chuyển không được âm!');
      }
      const shippingFee = Math.round(rawShippingFee); // Phí vận chuyển hợp lệ >= 0đ
      const totalAmount = price * quantity + shippingFee; // Tổng tiền = Tiền hàng + Phí ship

      return this.prisma.$transaction(async (tx) => {
        // 1. Trừ kho nguyên tử có điều kiện (quantity >= quantity) để chống bán âm tồn kho khi nhiều người đặt cùng lúc
        const decremented = await tx.productBatch.updateMany({
          where: { id: latestBatch.id, quantity: { gte: quantity } },
          data: { quantity: { decrement: quantity } },
        });
        if (decremented.count === 0) {
          throw new BadRequestException('Sản phẩm vừa hết hàng, vui lòng thử lại!');
        }

        // 2. Tạo đơn hàng (Lưu cả phone, storeId và shippingFee)
        const order = await tx.order.create({
          data: {
            userId,
            storeId: product.storeId,
            totalAmount,
            shippingFee, // Lưu phí ship vào database
            shippingAddress: this.buildStoredAddress(
              dto.shippingAddress,
              dto.receiverName,
              dto.toDistrictId,
              dto.toWardCode,
            ),
            phone: dto.phone,
            status: OrderStatus.PENDING,
            items: {
              create: [
                {
                  productId: product.id,
                  productBatchId: latestBatch.id,
                  quantity: quantity,
                  priceAtPurchase: price,
                },
              ],
            },
          },
        });

        // 3. Tăng số lượng đã bán
        await tx.product.update({
          where: { id: product.id },
          data: { soldCount: { increment: quantity } },
        });

        return {
          message: 'Đặt hàng thành công!',
          orderId: order.id,
          totalAmount,
        };
      });
    }

    // ========================================================
    // TRƯỜNG HỢP 2: ĐẶT HÀNG TỪ GIỎ HÀNG (Có hỗ trợ Đa gian hàng)
    // ========================================================
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            product: {
              include: {
                batches: { orderBy: { createdAt: 'desc' } },
              },
            },
          },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new BadRequestException('Giỏ hàng của bạn đang trống!');
    }

    let checkoutItems = cart.items;
    if (dto.cartItemIds && dto.cartItemIds.length > 0) {
      checkoutItems = cart.items.filter((item) =>
        dto.cartItemIds!.includes(item.id),
      );
      if (checkoutItems.length === 0) {
        throw new BadRequestException(
          'Không tìm thấy sản phẩm được chọn trong giỏ hàng!',
        );
      }
    }

    // Nhóm sản phẩm theo từng Cửa hàng (Store) để tách đơn hàng độc lập
    const itemsByStore: Record<string, typeof checkoutItems> = {};
    for (const item of checkoutItems) {
      const sId = item.product.storeId;
      if (!itemsByStore[sId]) itemsByStore[sId] = [];
      itemsByStore[sId].push(item);
    }

    return this.prisma.$transaction(async (tx) => {
      const createdOrders: any[] = [];
      let grandTotal = 0;

      // duyệt từng shop trong giỏ hàng để tạo đơn riêng
      for (const storeId of Object.keys(itemsByStore)) {
        const storeItems = itemsByStore[storeId];
        // Tính tổng tiền hàng của từng cửa hàng (chưa tính phí ship)
        let storeTotal = 0;
        const validatedItems: Array<{ item: (typeof storeItems)[number]; latestBatch: any }> = [];

        // Kiểm tra lại toàn bộ trạng thái sản phẩm, cửa hàng, HSD và tồn kho TỨC THỜI trong Transaction
        // (Ngăn trường hợp hàng bị xóa/chờ duyệt/khóa shop sau khi thêm vào giỏ và chống bán âm kho)
        for (const item of storeItems) {
          const freshProduct = await tx.product.findUnique({
            where: { id: item.productId },
            include: {
              store: true,
              batches: { orderBy: { createdAt: 'desc' }, take: 1 },
            },
          });

          if (!freshProduct || freshProduct.deletedAt !== null || !freshProduct.isActive) {
            throw new BadRequestException(
              `Sản phẩm "${item.product.name}" đã bị xóa hoặc đang chờ duyệt lại, vui lòng xóa khỏi giỏ hàng!`,
            );
          }

          if (!freshProduct.store || freshProduct.store.deletedAt !== null) {
            throw new BadRequestException(
              `Gian hàng của sản phẩm "${freshProduct.name}" hiện đã ngừng kinh doanh!`,
            );
          }

          // Chặn chủ cửa hàng tự mua sản phẩm của chính mình
          if (freshProduct.store.ownerId === userId) {
            throw new BadRequestException(
              `Bạn không thể tự đặt mua sản phẩm "${freshProduct.name}" từ chính cửa hàng của mình!`,
            );
          }

          const latestBatch = freshProduct.batches[0];
          if (!latestBatch) {
            throw new BadRequestException(
              `Sản phẩm ${freshProduct.name} chưa có lô hàng để bán!`,
            );
          }
          // Chặn đặt hàng nếu lô hàng mới nhất đã hết hạn sử dụng
          if (new Date(latestBatch.expiryDate).getTime() <= Date.now()) {
            throw new BadRequestException(
              `Sản phẩm "${freshProduct.name}" đã hết hạn sử dụng, không thể đặt hàng! Vui lòng xóa khỏi giỏ hàng.`,
            );
          }
          if (latestBatch.quantity < item.quantity) {
            throw new BadRequestException(
              `Sản phẩm ${freshProduct.name} không đủ tồn kho (còn ${latestBatch.quantity})!`,
            );
          }

          storeTotal += latestBatch.price * item.quantity;
          validatedItems.push({ item, latestBatch });
        }

        // Phí vận chuyển cho từng cửa hàng: Kiểm tra chặt >= 0 và làm tròn số nguyên chống giả mạo phí ship âm
        let storeShippingFee = 0;
        if (dto.storeShippingFees && dto.storeShippingFees[storeId] !== undefined) {
          const parsedFee = Number(dto.storeShippingFees[storeId]);
          if (Number.isNaN(parsedFee) || parsedFee < 0) {
            throw new BadRequestException('Phí vận chuyển của cửa hàng không hợp lệ!');
          }
          storeShippingFee = Math.round(parsedFee);
        } else {
          const rawTotalShipping = Number(dto.shippingFee) || 0;
          if (rawTotalShipping < 0) {
            throw new BadRequestException('Phí vận chuyển không được âm!');
          }
          const storeCount = Object.keys(itemsByStore).length;
          storeShippingFee =
            storeCount > 0 ? Math.round(rawTotalShipping / storeCount) : 0;
        }
        const finalStoreTotal = storeTotal + storeShippingFee;

        // Trừ tồn kho có điều kiện (quantity >= item.quantity) trước khi tạo đơn để chống overselling
        for (const { item, latestBatch } of validatedItems) {
          const decremented = await tx.productBatch.updateMany({
            where: { id: latestBatch.id, quantity: { gte: item.quantity } },
            data: { quantity: { decrement: item.quantity } },
          });
          if (decremented.count === 0) {
            throw new BadRequestException(
              `Sản phẩm "${item.product?.name || 'nông sản'}" vừa không đủ tồn kho, vui lòng kiểm tra lại giỏ hàng!`,
            );
          }

          await tx.product.update({
            where: { id: item.productId },
            data: { soldCount: { increment: item.quantity } },
          });
        }

        // Tạo đơn hàng riêng cho từng Store dựa trên dữ liệu lô đã xác thực trong Transaction
        const order = await tx.order.create({
          data: {
            userId,
            storeId,
            totalAmount: finalStoreTotal,
            shippingFee: storeShippingFee, // Lưu phí ship vào database
            shippingAddress: this.buildStoredAddress(
              dto.shippingAddress,
              dto.receiverName,
              dto.toDistrictId,
              dto.toWardCode,
            ),
            phone: dto.phone,
            status: OrderStatus.PENDING,
            items: {
              create: validatedItems.map(({ item, latestBatch }) => ({
                productId: item.productId,
                productBatchId: latestBatch.id,
                quantity: item.quantity,
                priceAtPurchase: latestBatch.price,
              })),
            },
          },
        });

        createdOrders.push(order);
        grandTotal += finalStoreTotal;
      }

      // Xóa các món đã mua khỏi giỏ hàng
      const boughtItemIds = checkoutItems.map((item) => item.id);
      await tx.cartItem.deleteMany({
        where: {
          cartId: cart.id,
          id: { in: boughtItemIds },
        },
      });

      return {
        message: 'Đặt hàng thành công!',
        orderId: createdOrders[0]?.id,
        orderIds: createdOrders.map((o) => o.id),
        totalAmount: grandTotal,
      };
    });
  }

  // Truy vấn lịch sử đơn hàng của người dùng
  async getUserOrders(userId: string) {
    const orders = await this.prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        store: { select: { id: true, name: true, logoUrl: true } },
        payment: { select: { provider: true, isSuccess: true, paymentDate: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, imageUrl: true } },
            batch: true,
          },
        },
      },
    });
    return orders.map((o) => this.parseCancelInfo(o));
  }

  // Lấy danh sách đơn hàng cho người bán (Seller) và Quản trị viên (Admin)
  async getStoreOrders(userId: string, role?: string) {
    if (role === Role.ADMIN) {
      const orders = await this.prisma.order.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          store: { select: { id: true, name: true, logoUrl: true, phone: true } },
          user: { select: { fullName: true, phone: true } },
          payment: true, // <-- Bổ sung dòng này để Admin theo dõi phương thức thanh toán COD / VNPay
          items: {
            include: {
              product: { select: { id: true, name: true, imageUrl: true } },
              batch: true,
            },
          },
        },
      });
      return orders.map((o) => this.parseCancelInfo(o));
    }

    const store = await this.prisma.store.findUnique({
      where: { ownerId: userId },
    });

    if (!store) {
      throw new NotFoundException('Bạn chưa có cửa hàng!');
    }

    const orders = await this.prisma.order.findMany({
      where: {
        OR: [
          { storeId: store.id },
          { items: { some: { product: { storeId: store.id } } } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { fullName: true, phone: true } },
        payment: true,
        items: {
          where: { product: { storeId: store.id } },
          include: {
            product: { select: { id: true, name: true, imageUrl: true } },
            batch: true,
          },
        },
      },
    });
    return orders.map((o) => this.parseCancelInfo(o));
  }

  // =========================================================================
  // CẬP NHẬT TRẠNG THÁI ĐƠN HÀNG (Chuẩn hóa máy trạng thái & Trọng tài Admin)
  // =========================================================================
  async updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    userId: string,
    userRole: Role,
    cancelReason?: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { fullName: true, phone: true } },
        store: { select: { name: true, phone: true, address: true } },
        payment: true,
        items: {
          include: {
            product: { select: { name: true } },
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng này!');
    }

    // 1. NGUYÊN TẮC BẢO VỆ TRẠNG THÁI CUỐI (TERMINAL STATE):
    // Đơn hàng đã COMPLETED hoặc CANCELLED là đã đóng băng vĩnh viễn, không ai được phép sửa đổi
    if (order.status === OrderStatus.CANCELLED || order.status === OrderStatus.COMPLETED) {
      throw new BadRequestException(
        `Đơn hàng này đã ở trạng thái đóng băng (${
          order.status === OrderStatus.COMPLETED ? 'Đã hoàn thành' : 'Đã hủy'
        }), không thể thay đổi nữa!`,
      );
    }

    // 2. PHÂN QUYỀN THỰC TẾ:
    // Nếu là SELLER: Chỉ được cập nhật đơn hàng thuộc shop của mình quản lý
    if (userRole === Role.SELLER) {
      const store = await this.prisma.store.findUnique({
        where: { ownerId: userId },
      });
      if (!store || order.storeId !== store.id) {
        throw new ForbiddenException(
          'Bạn không có quyền cập nhật trạng thái đơn hàng này!',
        );
      }
    }

    // Nếu là ADMIN: Quyền can thiệp của Admin chỉ là HỦY ĐƠN (CANCELLED) khi có khiếu nại hoặc tranh chấp.
    // Admin không đóng gói (PACKING) hay đi giao hàng (SHIPPING) thay cho Shop/Shipper!
    if (userRole === Role.ADMIN && status !== OrderStatus.CANCELLED) {
      throw new BadRequestException(
        'Quản trị viên chỉ có quyền can thiệp HỦY ĐƠN khi có sự cố hoặc khiếu nại! Tiến trình đóng gói và giao vận do Chủ cửa hàng thực hiện.',
      );
    }

    // 2B. KHÓA CHẶT THỨ TỰ CHUYỂN TRẠNG THÁI HỢP LỆ (Không cho nhảy cóc bỏ qua bước giao vận GHN hoặc quay ngược trạng thái)
    if (status !== OrderStatus.CANCELLED) {
      const allowedNextStatus: Partial<Record<OrderStatus, OrderStatus>> = {
        [OrderStatus.PENDING]: OrderStatus.PACKING,
        [OrderStatus.PACKING]: OrderStatus.SHIPPING,
        [OrderStatus.SHIPPING]: OrderStatus.COMPLETED,
      };
      if (allowedNextStatus[order.status] !== status) {
        throw new BadRequestException(
          `Không thể chuyển trạng thái đơn hàng từ ${order.status} sang ${status}! Vui lòng thực hiện đúng tuần tự.`,
        );
      }
    }

    // 3. XỬ LÝ HỦY ĐƠN: Hoàn trả số lượng nông sản về đúng lô hàng, giảm số lượng đã bán & hủy vận đơn GHN nếu đã tạo
    if (status === OrderStatus.CANCELLED) {
      const parsedBeforeCancel = this.parseCancelInfo(order);

      const cancelledOrder = await this.prisma.$transaction(async (tx) => {
        // Kiểm tra lại trạng thái tức thời TRONG Transaction để chống race condition hoàn kho 2 lần
        const freshOrder = await tx.order.findUnique({ where: { id: orderId } });
        if (
          !freshOrder ||
          freshOrder.status === OrderStatus.CANCELLED ||
          freshOrder.status === OrderStatus.COMPLETED
        ) {
          throw new BadRequestException(
            'Đơn hàng này đã được hủy hoặc đã hoàn thành trước đó, không thể hủy lại!',
          );
        }

        const marker = ' || [CANCEL_INFO]:';
        const cleanAddress = this.getCleanAddress(freshOrder.shippingAddress);
        const reasonText =
          cancelReason ||
          (userRole === Role.SELLER
            ? 'Chủ cửa hàng hủy đơn'
            : 'Quản trị viên can thiệp hủy đơn');
        const encodedAddress = `${cleanAddress}${marker}${userRole}|${reasonText}`;

        const updatedOrder = await tx.order.update({
          where: { id: orderId },
          data: {
            status: OrderStatus.CANCELLED,
            shippingAddress: encodedAddress,
          },
        });

        for (const item of order.items) {
          if (item.productBatchId) {
            await tx.productBatch.update({
              where: { id: item.productBatchId },
              data: { quantity: { increment: item.quantity } }, // Hoàn kho
            });
          }
          await tx.product.update({
            where: { id: item.productId },
            data: { soldCount: { decrement: item.quantity } }, // Giảm số lượng đã bán
          });
        }
        return this.parseCancelInfo(updatedOrder);
      });

      // Hủy vận đơn GHN sau khi đã chốt hủy thành công trong DB (tránh hủy nhầm nếu giao dịch lỗi)
      if (parsedBeforeCancel.trackingCode) {
        await this.shippingService.cancelGhnOrder(
          parsedBeforeCancel.trackingCode,
        );
      }

      return cancelledOrder;
    }

    // 4. CHẶN XỬ LÝ ĐƠN VNPAY CHƯA THANH TOÁN: Không cho xác nhận/giao hàng/hoàn thành đơn VNPay khi khách chưa trả tiền
    if (order.payment?.provider === 'VNPAY' && !order.payment?.isSuccess) {
      throw new BadRequestException(
        'Đơn hàng thanh toán trực tuyến VNPay này chưa được thanh toán thành công, không thể chuyển trạng thái giao hàng!',
      );
    }

    // 4B. XỬ LÝ HOÀN THÀNH ĐƠN (COMPLETED): Chỉ tự động đánh dấu thanh toán thành công cho đơn COD (không áp dụng cho VNPay)
    if (status === OrderStatus.COMPLETED) {
      await this.prisma.payment.updateMany({
        where: { orderId: orderId, provider: 'COD', isSuccess: false },
        data: { isSuccess: true, paymentDate: new Date() },
      });
    }

    // 5. KHI SHOP BẤM "GIAO HÀNG NGAY" (SHIPPING): Tự động đẩy vận đơn thật lên GHN Sandbox
    let nextStoredAddress = this.getCleanAddress(order.shippingAddress);
    if (status === OrderStatus.SHIPPING) {
      const parsedOrder = this.parseCancelInfo(order);
      if (!parsedOrder.trackingCode) {
        const totalQty = order.items.reduce(
          (sum, it) => sum + (it.quantity || 1),
          0,
        );
        const isPaid = Boolean(order.payment?.isSuccess);
        // Lấy đúng địa chỉ kho gửi của Cửa hàng (nếu shop đã cài đặt khu vực GHN)
        const parsedStore = parseStoreAddress(order.store?.address);

        const ghnResult = await this.shippingService.createGhnOrder({
          fromName: order.store?.name || 'AgriMarket - Kho Nông Sản Sạch',
          fromPhone: order.store?.phone || undefined,
          fromAddress: parsedStore.address || undefined,
          fromDistrictId: parsedStore.shippingRegion?.districtId,
          fromWardCode: parsedStore.shippingRegion?.wardCode,
          toName:
            parsedOrder.receiverName || order.user?.fullName || 'Khách hàng',
          toPhone: order.phone || order.user?.phone || '0987654321',
          toAddress: parsedOrder.shippingAddress || 'Hà Nội',
          toDistrictId: parsedOrder.ghnDistrictId,
          toWardCode: parsedOrder.ghnWardCode,
          codAmount: isPaid ? 0 : order.totalAmount,
          weight: Math.max(500, totalQty * 500),
          clientOrderCode: `AGRI-${order.id.slice(0, 8).toUpperCase()}`,
          items: order.items.map((it: any) => ({
            name: it.product?.name || 'Nông sản sạch',
            quantity: it.quantity,
            price: it.priceAtPurchase,
          })),
        });

        if (ghnResult?.orderCode) {
          nextStoredAddress = `${nextStoredAddress} || [GHN_CODE]:${ghnResult.orderCode}`;
        }
      }
    }

    // 6. Cập nhật các trạng thái thông thường (PACKING, SHIPPING, COMPLETED)
    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status,
        ...(status === OrderStatus.SHIPPING || status === OrderStatus.COMPLETED
          ? { shippingAddress: nextStoredAddress }
          : {}),
      },
    });
    return this.parseCancelInfo(updated);
  }

  // Xem chi tiết đơn hàng
  async getOrderById(orderId: string, userId: string, role?: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { fullName: true, phone: true } },
        store: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            address: true,
            ownerId: true,
          },
        },
        payment: { select: { provider: true, isSuccess: true, paymentDate: true } },
        items: {
          include: {
            batch: true,
            product: { select: { id: true, name: true, imageUrl: true } },
          },
        },
      },
    });

    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng');

    const isBuyer = order.userId === userId;
    const isSeller = (order.store as any)?.ownerId === userId;
    const isAdmin = role === Role.ADMIN;

    if (!isBuyer && !isSeller && !isAdmin) {
      throw new ForbiddenException('Bạn không có quyền xem đơn hàng này');
    }

    const parsed = this.parseCancelInfo(order);
    return {
      ...parsed,
      store: parsed.store
        ? {
            ...parsed.store,
            address: parseStoreAddress((parsed.store as any).address).address,
          }
        : parsed.store,
    };
  }

  // Người mua hủy đơn (Chống Race Condition hoàn kho 2 lần)
  async cancelOrder(orderId: string, userId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { fullName: true, phone: true } },
        store: { select: { name: true, phone: true, address: true } },
        payment: true,
        items: {
          include: {
            product: { select: { name: true } },
          },
        },
      },
    });

    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng!');
    if (order.userId !== userId) {
      throw new ForbiddenException('Bạn không có quyền hủy đơn hàng này!');
    }
    // Chặn lớp 2: Đơn đã thanh toán trực tuyến (VNPay) thành công không thể tự hủy trực tiếp
    if (order.payment?.isSuccess) {
      throw new BadRequestException(
        'Đơn hàng đã thanh toán trực tuyến thành công, không thể tự hủy trực tiếp!',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Kiểm tra trạng thái trực tiếp trong Transaction để chống race condition
      const checkOrder = await tx.order.findUnique({ where: { id: orderId } });
      if (!checkOrder || checkOrder.status !== OrderStatus.PENDING) {
        throw new BadRequestException(
          'Đơn hàng đã được xử lý hoặc đã hủy trước đó, không thể hủy lại!',
        );
      }

      // 2. Chuyển trạng thái sang CANCELLED và lưu thông tin người mua chủ động hủy
      const marker = ' || [CANCEL_INFO]:';
      const cleanAddress = this.getCleanAddress(order.shippingAddress);
      const updatedOrder = await tx.order.update({
        where: { id: orderId },
        data: {
          status: OrderStatus.CANCELLED,
          shippingAddress: `${cleanAddress}${marker}BUYER|Khách hàng chủ động hủy đơn`,
        },
      });

      // 3. Hoàn tồn kho VÀ giảm soldCount
      for (const item of order.items) {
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

      return {
        message: 'Hủy đơn hàng thành công và đã hoàn lại số lượng vào kho!',
        order: this.parseCancelInfo(updatedOrder),
      };
    });
  }

  // Admin gửi nhắc nhở thủ công thúc giục Shop giao đơn gấp
  async remindOrder(orderId: string, message?: string) {
    const order = await this.prisma.order.findUnique({ where: { id: orderId } });
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng!');
    }
    if (order.status !== OrderStatus.PENDING && order.status !== OrderStatus.PACKING) {
      throw new BadRequestException(
        'Chỉ có thể gửi nhắc nhở đối với đơn đang chờ xác nhận hoặc đang đóng gói!',
      );
    }

    const cleanAddress = this.getCleanAddress(order.shippingAddress);
    const remindText =
      message?.trim() || 'Quản trị viên nhắc nhở: Vui lòng đóng gói và gửi đơn hàng này gấp!';
    const encodedAddress = `${cleanAddress} || [ADMIN_REMIND]:${remindText}`;

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: { shippingAddress: encodedAddress },
    });
    return this.parseCancelInfo(updated);
  }
}