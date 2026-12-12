import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { UpdateReviewDto } from './dto/update-review.dto';
import { Role } from '../auth/role.enum';
import { OrderStatus } from '@prisma/client';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tạo đánh giá mới cho sản phẩm.
   * Logic bảo mật & nghiệp vụ:
   * 1. Sản phẩm phải tồn tại.
   * 2. Người dùng phải từng mua sản phẩm này trong đơn hàng COMPLETED.
   * 3. Khách hàng mua lại nhiều lần (nhiều đơn COMPLETED) được phép đánh giá tương ứng với số lần mua (1 đơn hoàn thành = 1 lượt đánh giá, vẫn chống spam).
   */
  async create(userId: string, createReviewDto: CreateReviewDto) {
    // 1. Kiểm tra sản phẩm có tồn tại hay không
    const product = await this.prisma.product.findUnique({
      where: { id: createReviewDto.productId, deletedAt: null },
    });
    if (!product) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }

    // 2. Đếm số đơn hàng HOÀN THÀNH mà người dùng đã mua sản phẩm này
    const completedOrderCount = await this.prisma.order.count({
      where: {
        userId,
        status: OrderStatus.COMPLETED,
        items: {
          some: {
            productId: createReviewDto.productId,
          },
        },
      },
    });

    if (completedOrderCount === 0) {
      throw new ForbiddenException(
        'Bạn chỉ có thể đánh giá sản phẩm sau khi đã mua và nhận hàng thành công (Đơn hàng Hoàn thành)!',
      );
    }

    // 3. Cho phép đánh giá nhiều lần tương ứng số đơn hàng đã mua thành công (tránh spam nhiều đánh giá cho 1 đơn)
    const existingReviewCount = await this.prisma.review.count({
      where: {
        userId,
        productId: createReviewDto.productId,
        deletedAt: null,
      },
    });

    if (existingReviewCount >= completedOrderCount) {
      throw new BadRequestException(
        'Bạn đã đánh giá hết số lần mua sản phẩm này! Bạn có thể chỉnh sửa đánh giá cũ trong mục Đánh giá của tôi.',
      );
    }

    // 4. Lưu đánh giá vào CSDL
    return this.prisma.review.create({
      data: {
        userId,
        productId: createReviewDto.productId,
        rating: createReviewDto.rating,
        comment: createReviewDto.comment,
      },
    });
  }

  async findAll() {
    return this.prisma.review.findMany({
      where: { deletedAt: null },
      take: 10,
      include: {
        user: { select: { fullName: true, avatarUrl: true } },
        product: { select: { name: true, imageUrl: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findMyReviews(userId: string) {
    return this.prisma.review.findMany({
      where: { userId, deletedAt: null },
      include: {
        product: {
          select: { id: true, name: true, imageUrl: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findByProduct(productId: string) {
    return this.prisma.review.findMany({
      where: { productId, deletedAt: null },
      include: {
        user: {
          select: { fullName: true, avatarUrl: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async update(
    userId: string,
    reviewId: string,
    updateReviewDto: UpdateReviewDto,
  ) {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId, deletedAt: null },
    });

    if (!review) {
      throw new NotFoundException('Không tìm thấy đánh giá');
    }

    if (review.userId !== userId) {
      throw new ForbiddenException('Bạn không có quyền sửa đánh giá này');
    }

    return this.prisma.review.update({
      where: { id: reviewId },
      data: updateReviewDto,
    });
  }

  async remove(userId: string, userRole: string, reviewId: string) {
    const review = await this.prisma.review.findUnique({
      where: { id: reviewId, deletedAt: null },
    });

    if (!review) {
      throw new NotFoundException('Không tìm thấy đánh giá');
    }

    if (review.userId !== userId && userRole !== Role.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền xóa đánh giá này');
    }

    return this.prisma.review.update({
      where: { id: reviewId },
      data: { deletedAt: new Date() },
    });
  }
}