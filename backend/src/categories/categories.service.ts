import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

// Marker lưu URL ảnh đại diện danh mục trong cột description (không cần sửa schema.prisma)
const CATEGORY_IMAGE_MARKER = '[IMG]:';

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  // Bóc tách URL ảnh danh mục từ cột description (nếu Admin đã tải ảnh lên Cloudinary)
  private formatCategory<T extends { description?: string | null }>(
    cat: T,
  ): T & { imageUrl: string | null } {
    const raw = cat?.description?.trim() || '';
    const imageUrl = raw.startsWith(CATEGORY_IMAGE_MARKER)
      ? raw.slice(CATEGORY_IMAGE_MARKER.length).trim() || null
      : null;

    return {
      ...cat,
      imageUrl,
    };
  }

  // 1. Tạo danh mục mới (hỗ trợ upload ảnh đại diện lên Cloudinary)
  async create(createCategoryDto: CreateCategoryDto, file?: any) {
    let storedDescription = createCategoryDto.description?.trim() || null;

    if (file) {
      const uploadResult = await this.cloudinary.uploadImage(file);
      const imageUrl = uploadResult.secure_url || uploadResult.url;
      if (imageUrl) {
        storedDescription = `${CATEGORY_IMAGE_MARKER}${imageUrl}`;
      }
    }

    const created = await this.prisma.category.create({
      data: {
        name: createCategoryDto.name.trim(),
        description: storedDescription,
      },
    });
    return this.formatCategory(created);
  }

  // 2. Lấy danh sách danh mục (kèm số lượng sản phẩm và ảnh đại diện)
  async findAll() {
    const categories = await this.prisma.category.findMany({
      where: { deletedAt: null },
      include: {
        _count: {
          select: { products: { where: { deletedAt: null } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return categories.map((cat) => this.formatCategory(cat));
  }

  // 3. Xem chi tiết 1 danh mục
  async findOne(id: string) {
    const cat = await this.prisma.category.findUnique({
      where: { id },
    });
    return cat ? this.formatCategory(cat) : null;
  }

  // 4. Cập nhật thông tin hoặc thay ảnh đại diện danh mục
  async update(id: string, updateCategoryDto: UpdateCategoryDto, file?: any) {
    let nextDescription: string | undefined = undefined;

    if (file) {
      const uploadResult = await this.cloudinary.uploadImage(file);
      const imageUrl = uploadResult.secure_url || uploadResult.url;
      if (imageUrl) {
        nextDescription = `${CATEGORY_IMAGE_MARKER}${imageUrl}`;
      }
    } else if (updateCategoryDto.description !== undefined) {
      nextDescription = updateCategoryDto.description.trim();
    }

    const updated = await this.prisma.category.update({
      where: { id },
      data: {
        ...(updateCategoryDto.name ? { name: updateCategoryDto.name.trim() } : {}),
        ...(nextDescription !== undefined ? { description: nextDescription } : {}),
      },
    });
    return this.formatCategory(updated);
  }

  // 5. Xóa mềm danh mục (Có kiểm tra an toàn: Không xóa nếu danh mục đang có sản phẩm)
  async remove(id: string) {
    const activeProductsCount = await this.prisma.product.count({
      where: { categoryId: id, deletedAt: null },
    });

    if (activeProductsCount > 0) {
      throw new BadRequestException(
        `Không thể xóa danh mục đang có ${activeProductsCount} sản phẩm hoạt động! Vui lòng chuyển các sản phẩm sang danh mục khác trước khi xóa.`,
      );
    }

    return this.prisma.category.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}