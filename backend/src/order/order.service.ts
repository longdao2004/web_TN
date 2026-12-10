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

@Injectable()
export class OrderService {
  constructor(private prisma: PrismaService) {}

  // Gắn tên người nhận hàng vào chuỗi lưu trữ (không cần thay đổi DB Schema)
  private buildStoredAddress(shippingAddress: string, receiverName?: string) {
    const cleanAddr = (shippingAddress || '').trim();
    const cleanName = (receiverName || '').trim();
    return cleanName ? `${cleanAddr} || [RECEIVER_NAME]:${cleanName}` : cleanAddr;
  }

  // Lấy địa chỉ giao hàng gốc (giữ nguyên thẻ [RECEIVER_NAME] nếu có), loại bỏ các thẻ ghi chú hủy/nhắc
  private getCleanAddress(shippingAddress: string) {
    return (shippingAddress || '')
      .split(' || [CANCEL_INFO]:')[0]
      .split(' || [ADMIN_REMIND]:')[0];
  }

  // Bóc tách thông tin người nhận, hủy đơn và lời nhắc nhở khẩn cấp từ Admin lưu kèm trong shippingAddress (không cần sửa DB Schema)
  private parseCancelInfo(order: any) {
    if (!order) return order;
    let cleanAddress = order.shippingAddress || '';
    let receiverName: string | null = null;
    let cancelledBy: string | null = null;
    let cancelReason: string | null = null;
    let adminRemind: string | null = null;

    const remindMarker = ' || [ADMIN_REMIND]:';
    if (cleanAddress.includes(remindMarker)) {
      const [before, remindText] = cleanAddress.split(remindMarker);
      cleanAddress = before;
      adminRemind = remindText || null;
    }

    const cancelMarker = ' || [CANCEL_INFO]:';
    if (cleanAddress.includes(cancelMarker)) {
      const [before, meta] = cleanAddress.split(cancelMarker);
      cleanAddress = before;
      const [role, ...reasonParts] = (meta || '').split('|');
      cancelledBy = role || null;
      cancelReason = reasonParts.join('|') || null;
    }

    const receiverMarker = ' || [RECEIVER_NAME]:';
    if (cleanAddress.includes(receiverMarker)) {
      const [before, nameText] = cleanAddress.split(receiverMarker);
      cleanAddress = before;
      receiverName = nameText?.trim() || null;
    }

    return {
      ...order,
      shippingAddress: cleanAddress,
      receiverName: receiverName || order.user?.fullName || null,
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
        include: { batches: { orderBy: { createdAt: 'desc' } } },
      });

      if (!product) throw new NotFoundException('Sản phẩm không tồn tại!');
      if (!product.isActive) {
        throw new BadRequestException('Sản phẩm này hiện đang tạm ngừng kinh doanh!');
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
      const shippingFee = Number(dto.shippingFee) || 0; // Phí vận chuyển (mặc định 0đ)
      const totalAmount = price * quantity + shippingFee; // Tổng tiền = Tiền hàng + Phí ship

      return this.prisma.$transaction(async (tx) => {
        // 1. Kiểm tra lại tồn kho trong transaction
        const currentBatch = await tx.productBatch.findUnique({
          where: { id: latestBatch.id },
        });
        if (!currentBatch || currentBatch.quantity < quantity) {
          throw new BadRequestException('Sản phẩm vừa hết hàng, vui lòng thử lại!');
        }

        // 2. Tạo đơn hàng (Lưu cả phone, storeId và shippingFee)
        const order = await tx.order.create({
          data: {
            userId,
            storeId: product.storeId,
            totalAmount,
            shippingFee, // Lưu phí ship vào database
            shippingAddress: this.buildStoredAddress(dto.shippingAddress, dto.receiverName),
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

        // 3. Trừ kho nguyên tử (Atomic decrement chống overselling)
        await tx.productBatch.update({
          where: { id: latestBatch.id },
          data: { quantity: { decrement: quantity } },
        });

        // 4. Tăng số lượng đã bán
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

      for (const storeId of Object.keys(itemsByStore)) {
        const storeItems = itemsByStore[storeId];
        let storeTotal = 0;

        for (const item of storeItems) {
          const latestBatch = item.product.batches[0];
          if (!latestBatch) {
            throw new BadRequestException(
              `Sản phẩm ${item.product.name} chưa có lô hàng để bán!`,
            );
          }
          // Chặn đặt hàng nếu sản phẩm trong giỏ đã hết hạn
          if (new Date(latestBatch.expiryDate).getTime() <= Date.now()) {
            throw new BadRequestException(
              `Sản phẩm "${item.product.name}" đã hết hạn sử dụng, không thể đặt hàng! Vui lòng xóa khỏi giỏ hàng.`,
            );
          }
          if (latestBatch.quantity < item.quantity) {
            throw new BadRequestException(
              `Sản phẩm ${item.product.name} không đủ tồn kho (còn ${latestBatch.quantity})!`,
            );
          }
          storeTotal += latestBatch.price * item.quantity;
        }

        // 🟢 Phí vận chuyển cho từng cửa hàng: Ưu tiên lấy phí riêng theo từng storeId nếu có
        let storeShippingFee = 0;
        if (dto.storeShippingFees && dto.storeShippingFees[storeId] !== undefined) {
          storeShippingFee = Number(dto.storeShippingFees[storeId]) || 0;
        } else {
          const storeCount = Object.keys(itemsByStore).length;
          storeShippingFee = storeCount > 0 ? (Number(dto.shippingFee) || 0) / storeCount : 0;
        }
        const finalStoreTotal = storeTotal + storeShippingFee;

        // Tạo đơn hàng riêng cho từng Store
        const order = await tx.order.create({
          data: {
            userId,
            storeId,
            totalAmount: finalStoreTotal,
            shippingFee: storeShippingFee, // Lưu phí ship vào database
            shippingAddress: this.buildStoredAddress(dto.shippingAddress, dto.receiverName),
            phone: dto.phone,
            status: OrderStatus.PENDING,
            items: {
              create: storeItems.map((item) => {
                const latestBatch = item.product.batches[0];
                return {
                  productId: item.productId,
                  productBatchId: latestBatch.id,
                  quantity: item.quantity,
                  priceAtPurchase: latestBatch.price,
                };
              }),
            },
          },
        });

        // Trừ tồn kho và tăng soldCount nguyên tử cho từng sản phẩm
        for (const item of storeItems) {
          const latestBatch = item.product.batches[0];
          await tx.productBatch.update({
            where: { id: latestBatch.id },
            data: { quantity: { decrement: item.quantity } },
          });

          await tx.product.update({
            where: { id: item.productId },
            data: { soldCount: { increment: item.quantity } },
          });
        }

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
          store: { select: { id: true, name: true, logoUrl: true } },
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
      include: { items: true },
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

    // 3. XỬ LÝ HỦY ĐƠN: Hoàn trả số lượng nông sản về đúng lô hàng, giảm số lượng đã bán & lưu kèm lý do hủy
    if (status === OrderStatus.CANCELLED) {
      return this.prisma.$transaction(async (tx) => {
        const marker = ' || [CANCEL_INFO]:';
        const cleanAddress = this.getCleanAddress(order.shippingAddress);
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
    }

    // 4. XỬ LÝ HOÀN THÀNH ĐƠN (COMPLETED): Tự động đánh dấu thanh toán COD thành công
    if (status === OrderStatus.COMPLETED) {
      await this.prisma.payment.updateMany({
        where: { orderId: orderId, isSuccess: false },
        data: { isSuccess: true, paymentDate: new Date() },
      });
    }

    // 5. Cập nhật các trạng thái thông thường (PACKING, SHIPPING) do Shop thực hiện
    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        status,
        // Nếu Shop đã bấm giao hàng hoặc hoàn thành thì gỡ cờ nhắc nhở của Admin
        ...(status === OrderStatus.SHIPPING || status === OrderStatus.COMPLETED
          ? { shippingAddress: this.getCleanAddress(order.shippingAddress) }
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
        store: { select: { id: true, name: true, logoUrl: true, ownerId: true } },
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

    return this.parseCancelInfo(order);
  }

  // Người mua hủy đơn (Chống Race Condition hoàn kho 2 lần)
  async cancelOrder(orderId: string, userId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });

    if (!order) throw new NotFoundException('Không tìm thấy đơn hàng!');
    if (order.userId !== userId) {
      throw new ForbiddenException('Bạn không có quyền hủy đơn hàng này!');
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