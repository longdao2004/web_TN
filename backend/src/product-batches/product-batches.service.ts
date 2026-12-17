import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductBatchDto } from './dto/create-product-batch.dto';
import { UpdateProductBatchDto } from './dto/update-product-batch.dto';
import { Role } from '../auth/role.enum';

@Injectable()
export class ProductBatchesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tạo lô hàng mới cho sản phẩm.
   * Logic quan trọng: Chỉ chủ sở hữu gian hàng (Seller) mới được phép tạo lô hàng cho sản phẩm của mình.
   */
  async create(
    userId: string,
    createProductBatchDto: CreateProductBatchDto,
    userRole?: string,
  ) {
    // 1. Kiểm tra sản phẩm có tồn tại và ai là chủ cửa hàng
    const product = await this.prisma.product.findUnique({
      where: { id: createProductBatchDto.productId, deletedAt: null },
      include: { store: true }, // Include store để lấy ownerId
    });

    if (!product) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }

    // 2. Phân quyền: Chỉ chủ cửa hàng sở hữu hoặc ADMIN mới được tạo lô hàng
    if (userRole !== Role.ADMIN && product.store.ownerId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền tạo lô hàng cho sản phẩm này',
      );
    }

    // 3. Kiểm tra tính hợp lệ của ngày thu hoạch, hạn sử dụng, số lượng và giá bán
    const harvestDate = new Date(createProductBatchDto.harvestDate);
    const expiryDate = new Date(createProductBatchDto.expiryDate);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    if (harvestDate.getTime() > endOfToday.getTime()) {
      throw new BadRequestException(
        'Ngày thu hoạch không được lớn hơn ngày hôm nay!',
      );
    }
    if (expiryDate.getTime() <= harvestDate.getTime()) {
      throw new BadRequestException(
        'Hạn sử dụng của lô hàng phải lớn hơn ngày thu hoạch!',
      );
    }
    if (Number(createProductBatchDto.quantity) < 0) {
      throw new BadRequestException('Số lượng tồn kho không được nhỏ hơn 0!');
    }
    if (Number(createProductBatchDto.price) <= 0) {
      throw new BadRequestException('Giá bán của lô hàng phải lớn hơn 0!');
    }

    // 4. Tạo lô hàng (lưu kèm originalPrice nếu người bán nhập giá gốc lớn hơn giá bán)
    const salePrice = Number(createProductBatchDto.price);
    const rawOriginalPrice =
      createProductBatchDto.originalPrice !== undefined &&
      createProductBatchDto.originalPrice !== null
        ? Number(createProductBatchDto.originalPrice)
        : null;
    const validOriginalPrice =
      rawOriginalPrice && rawOriginalPrice > salePrice
        ? rawOriginalPrice
        : null;

    return this.prisma.productBatch.create({
      data: {
        productId: createProductBatchDto.productId,
        harvestDate,
        expiryDate,
        quantity: Number(createProductBatchDto.quantity),
        price: salePrice,
        ...(validOriginalPrice !== null
          ? { originalPrice: validOriginalPrice }
          : {}),
      },
    });
  }

  /**
   * Lấy danh sách lô hàng của một sản phẩm.
   * Logic quan trọng: Ưu tiên trả về các lô hàng có ngày hết hạn gần nhất lên trước để ưu tiên hiển thị/bán.
   */
  async findByProduct(productId: string) {
    return this.prisma.productBatch.findMany({
      where: { productId },
      orderBy: { expiryDate: 'asc' }, // Sắp xếp theo hạn sử dụng tăng dần
    });
  }

  /**
   * Cập nhật thông tin lô hàng.
   * Logic: Kiểm tra quyền sở hữu như lúc tạo.
   */
  async update(
    userId: string,
    batchId: string,
    updateProductBatchDto: UpdateProductBatchDto,
    userRole?: string,
  ) {
    const batch = await this.prisma.productBatch.findUnique({
      where: { id: batchId },
      include: { product: { include: { store: true } } },
    });

    if (!batch) {
      throw new NotFoundException('Lô hàng không tồn tại');
    }

    if (userRole !== Role.ADMIN && batch.product.store.ownerId !== userId) {
      throw new ForbiddenException('Bạn không có quyền cập nhật lô hàng này');
    }

    const updateData: any = { ...updateProductBatchDto };
    // Format lại chuỗi ISO thành Date Object nếu có cập nhật
    if (updateData.harvestDate)
      updateData.harvestDate = new Date(updateData.harvestDate);
    if (updateData.expiryDate)
      updateData.expiryDate = new Date(updateData.expiryDate);

    // Kiểm tra lại ràng buộc ngày, tồn kho và giá bán sau khi cập nhật
    const nextHarvest = updateData.harvestDate || batch.harvestDate;
    const nextExpiry = updateData.expiryDate || batch.expiryDate;
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    if (new Date(nextHarvest).getTime() > endOfToday.getTime()) {
      throw new BadRequestException(
        'Ngày thu hoạch không được lớn hơn ngày hôm nay!',
      );
    }
    if (new Date(nextExpiry).getTime() <= new Date(nextHarvest).getTime()) {
      throw new BadRequestException(
        'Hạn sử dụng của lô hàng phải lớn hơn ngày thu hoạch!',
      );
    }
    if (updateData.quantity !== undefined && Number(updateData.quantity) < 0) {
      throw new BadRequestException('Số lượng tồn kho không được nhỏ hơn 0!');
    }
    if (updateData.price !== undefined && Number(updateData.price) <= 0) {
      throw new BadRequestException('Giá bán của lô hàng phải lớn hơn 0!');
    }

    return this.prisma.productBatch.update({
      where: { id: batchId },
      data: updateData,
    });
  }

  /**
   * Xóa lô hàng.
   * Logic quan trọng:
   * - Phân quyền: Chủ cửa hàng hoặc Admin.
   * - An toàn dữ liệu: Không cho phép xóa lô hàng nếu đã có người đặt mua (có trong OrderItem).
   */
  async remove(userId: string, userRole: string, batchId: string) {
    const batch = await this.prisma.productBatch.findUnique({
      where: { id: batchId },
      include: { product: { include: { store: true } } },
    });

    if (!batch) {
      throw new NotFoundException('Lô hàng không tồn tại');
    }

    // Admin có thể xóa, hoặc đúng chủ cửa hàng mới được xóa
    if (batch.product.store.ownerId !== userId && userRole !== Role.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền xóa lô hàng này');
    }

    // Đảm bảo tính toàn vẹn: Kiểm tra xem đã có đơn hàng nào mua lô này chưa
    const orders = await this.prisma.orderItem.findFirst({
      where: { productBatchId: batchId },
    });
    if (orders) {
      const isExpired = new Date(batch.expiryDate).getTime() <= Date.now();
      throw new ForbiddenException(
        isExpired
          ? 'Lô hàng này đã hết hạn và đã có đơn đặt mua nên hệ thống đã tự động ngừng bán, đồng thời giữ lại để đối soát và truy xuất nguồn gốc (không thể xóa).'
          : 'Không thể xóa vì lô hàng này đã có đơn đặt mua (cần giữ lại để đối soát và truy xuất nguồn gốc). Nếu muốn ngừng bán sớm, vui lòng sửa số lượng của lô về 0.',
      );
    }

    await this.prisma.productBatch.delete({
      where: { id: batchId },
    });

    return { message: 'Xóa lô hàng thành công' };
  }
}
