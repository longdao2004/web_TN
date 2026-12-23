import { CloudinaryService } from '../cloudinary/cloudinary.service';
import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStoreDto } from './dto/create-store.dto';
import { UpdateStoreDto } from './dto/update-store.dto';
import { Role } from '../auth/role.enum';
import { MailService } from '../mail/mail.service';
import {
  buildStoreAddress,
  formatStoreWithRegion,
  parseStoreAddress,
} from '../shipping/store-region.helper';
import { evaluateStoreTrust } from './store-trust.helper';

@Injectable()
export class StoresService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly mailService: MailService,
  ) {}

      async create(userId: string, createStoreDto: CreateStoreDto) {
    // 1. Kiểm tra xem người dùng đã từng có cửa hàng chưa
    const existingStore = await this.prisma.store.findUnique({
      where: { ownerId: userId },
    });

    // Bóc tách mã khu vực GHN (nếu có) ra khỏi DTO để lưu chung vào cột address
    const { provinceId, districtId, wardCode, streetDetail, address, ...baseData } =
      createStoreDto;
    const storedAddress =
      address !== undefined
        ? buildStoreAddress(address, { provinceId, districtId, wardCode, streetDetail })
        : undefined;

    if (existingStore) {
      // Nếu cửa hàng cũ ĐANG HOẠT ĐỘNG (chưa bị xóa) -> Chặn tạo trùng
      if (existingStore.deletedAt === null) {
        throw new BadRequestException('Bạn đã gửi đăng ký hoặc đã có một cửa hàng đang hoạt động');
      }

      // Nếu cửa hàng cũ ĐÃ BỊ KHÓA/XÓA TRƯỚC ĐÓ -> Tái kích hoạt và cập nhật thông tin cửa hàng mới
      // Giải pháp này xử lý triệt để lỗi trùng lặp Unique Constraint (ownerId) của PostgreSQL
      const restoredStore = await this.prisma.store.update({
        where: { id: existingStore.id },
        data: {
          ...baseData,
          ...(storedAddress !== undefined ? { address: storedAddress } : {}),
          deletedAt: null, // Mở khóa hoạt động lại
        },
      });

      return formatStoreWithRegion(restoredStore);
    }

    // 2. Nếu người dùng chưa từng tạo cửa hàng bao giờ -> Tạo mới bình thường
    const store = await this.prisma.store.create({
      data: {
        ...baseData,
        ...(storedAddress !== undefined ? { address: storedAddress } : {}),
        ownerId: userId,
      },
    });

    return formatStoreWithRegion(store);
  }

  async getMyStore(userId: string) {
    const store = await this.prisma.store.findUnique({
      where: { ownerId: userId },
      include: {
        _count: {
          select: { products: { where: { deletedAt: null } } },
        },
        products: {
          where: { deletedAt: null },
          select: {
            isActive: true,
            batches: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { expiryDate: true },
            },
            reviews: {
              where: { deletedAt: null },
              select: { rating: true },
            },
            certificates: true,
          },
        },
        orders: {
          select: { status: true, shippingAddress: true },
        },
      },
    });

    if (!store) {
      throw new NotFoundException('Không tìm thấy cửa hàng của bạn');
    }

    // Tự động tính trạng thái & tiến độ danh hiệu "Cửa hàng uy tín" cho chủ shop theo dõi
    const trust = evaluateStoreTrust({
      products: store.products,
      orders: store.orders,
    });
    const { products, orders, ...rest } = store;

    return formatStoreWithRegion({
      ...rest,
      rating: trust.rating,
      reviewsCount: trust.reviewsCount,
      isTrusted: trust.isTrusted,
      trustMetrics: trust.trustMetrics,
    });
  }

  async update(userId: string, updateStoreDto: UpdateStoreDto, files?: any) {
    const rawStore = await this.prisma.store.findUnique({
      where: { ownerId: userId },
    });
    if (!rawStore) {
      throw new NotFoundException('Không tìm thấy cửa hàng của bạn');
    }
    if (rawStore.deletedAt) {
      throw new BadRequestException('Gian hàng của bạn hiện đang bị tạm khóa, không thể cập nhật thông tin');
    }

    let uploadedLogoUrl: string | undefined = undefined;
    if (files?.logo?.[0]) {
      const uploadResult = await this.cloudinary.uploadImage(files.logo[0]);
      uploadedLogoUrl = uploadResult.secure_url || uploadResult.url;
    }
    let uploadedCoverUrl: string | undefined = undefined;
    if (files?.cover?.[0]) {
      const uploadResult = await this.cloudinary.uploadImage(files.cover[0]);
      uploadedCoverUrl = uploadResult.secure_url || uploadResult.url;
    }

    // Tách mã khu vực GHN ra khỏi DTO trước khi lưu vào bảng Store
    const {
      provinceId,
      districtId,
      wardCode,
      streetDetail,
      address,
      ...restDto
    } = updateStoreDto;

    // Xử lý địa chỉ kèm mã vùng GHN (giữ nguyên mã vùng cũ nếu chủ shop chỉ sửa tên/logo)
    const existingParsed = parseStoreAddress(rawStore.address);
    let nextAddress: string | undefined = undefined;

    if (provinceId && districtId && wardCode) {
      const displayAddress = address ?? existingParsed.address ?? '';
      nextAddress = buildStoreAddress(displayAddress, {
        provinceId,
        districtId,
        wardCode,
        streetDetail,
      });
    } else if (address !== undefined) {
      const cleanIncoming = parseStoreAddress(address).address || '';
      if (
        existingParsed.shippingRegion &&
        cleanIncoming.trim() === (existingParsed.address || '').trim()
      ) {
        nextAddress = rawStore.address ?? cleanIncoming;
      } else {
        nextAddress = cleanIncoming;
      }
    }

    const updated = await this.prisma.store.update({
      where: { id: rawStore.id },
      data: {
        ...restDto,
        ...(nextAddress !== undefined ? { address: nextAddress } : {}),
        ...(uploadedLogoUrl ? { logoUrl: uploadedLogoUrl } : {}),
        ...(uploadedCoverUrl ? { coverUrl: uploadedCoverUrl } : {}),
      } as any,
    });

    return formatStoreWithRegion(updated);
  }

  async findAll(filters?: {
    search?: string;
    province?: string;
    sort?: string;
    all?: boolean;
  }) {
    // Chỉ hiển thị các gian hàng ĐÃ ĐƯỢC PHÊ DUYỆT (Chủ shop mang quyền SELLER), trừ khi Admin yêu cầu lấy tất cả (all=true)
    const whereClause: any = { deletedAt: null };
    if (!filters?.all) {
      whereClause.owner = { role: 'SELLER' };
    }

    if (filters?.search) {
      whereClause.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { address: { contains: filters.search, mode: 'insensitive' } },
      ];
    }
    if (filters?.province) {
      whereClause.address = { contains: filters.province, mode: 'insensitive' };
    }

    let orderByClause: any = { createdAt: 'desc' };
    if (filters?.sort === 'rating') {
      orderByClause = { createdAt: 'desc' };
    } else if (filters?.sort === 'newest') {
      orderByClause = { createdAt: 'desc' };
    }

    // Tải danh sách cửa hàng kèm reviews, chứng nhận, lô mới nhất và đơn hàng để đánh giá uy tín tự động
    const stores = await this.prisma.store.findMany({
      where: whereClause,
      include: {
        owner: {
          select: { id: true, fullName: true, email: true, role: true },
        },
        _count: {
          select: { products: { where: { deletedAt: null } } },
        },
        products: {
          where: { deletedAt: null },
          select: {
            isActive: true,
            batches: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { expiryDate: true },
            },
            reviews: {
              where: { deletedAt: null },
              select: { rating: true },
            },
            certificates: true,
          },
        },
        orders: {
          select: { status: true, shippingAddress: true },
        },
      },
      orderBy: orderByClause,
    });

    // Đánh giá tự động nhãn "Cửa hàng uy tín" và đồng bộ số sản phẩm đang mở bán
    const mapped = stores.map((store) => {
      const trust = evaluateStoreTrust({
        products: store.products,
        orders: store.orders,
      });

      const { products, orders, ...rest } = store;
      return formatStoreWithRegion({
        ...rest,
        // Phía Admin (all=true) giữ tổng sản phẩm chưa xóa; phía Người mua đồng bộ đúng số sản phẩm đang mở bán
        _count: filters?.all
          ? store._count
          : { ...store._count, products: trust.activeProductsCount },
        rating: trust.rating,
        reviewsCount: trust.reviewsCount,
        isTrusted: trust.isTrusted,
        trustMetrics: trust.trustMetrics,
      });
    });

    // Ưu tiên hiển thị các Cửa hàng uy tín lên đầu; hỗ trợ sắp xếp theo rating khi có yêu cầu
    if (!filters?.all) {
      mapped.sort((a: any, b: any) => {
        if (filters?.sort === 'rating') {
          const ratingDiff = Number(b.rating || 0) - Number(a.rating || 0);
          if (ratingDiff !== 0) return ratingDiff;
        }
        return Number(b.isTrusted) - Number(a.isTrusted);
      });
    }
    return mapped;
  }

  async findOne(id: string) {
    // Chỉ cho phép xem trang công khai của gian hàng đang hoạt động và chủ shop đã được phê duyệt (SELLER)
    const store = await this.prisma.store.findFirst({
      where: { id, deletedAt: null, owner: { role: Role.SELLER } },
      include: {
        owner: {
          select: { fullName: true, email: true },
        },
        _count: {
          select: { products: { where: { deletedAt: null } } },
        },
        products: {
          where: { deletedAt: null },
          select: {
            isActive: true,
            batches: {
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: { expiryDate: true },
            },
            reviews: {
              where: { deletedAt: null },
              select: { rating: true },
            },
            certificates: true,
          },
        },
        orders: {
          select: { status: true, shippingAddress: true },
        },
      },
    });

    if (!store) {
      throw new NotFoundException('Không tìm thấy cửa hàng');
    }

    const trust = evaluateStoreTrust({
      products: store.products,
      orders: store.orders,
    });

    const { products, orders, ...rest } = store;
    return formatStoreWithRegion({
      ...rest,
      _count: { ...store._count, products: trust.activeProductsCount },
      rating: trust.rating,
      reviewsCount: trust.reviewsCount,
      isTrusted: trust.isTrusted,
      trustMetrics: trust.trustMetrics,
    });
  }

    async remove(id: string) {
    const store = await this.prisma.store.findUnique({
      where: { id, deletedAt: null },
      include: {
        owner: {
          select: { id: true, email: true, fullName: true, role: true },
        },
      },
    });
    if (!store) {
      throw new NotFoundException('Không tìm thấy cửa hàng');
    }

    const wasPending = store.owner?.role !== Role.SELLER;

    // 1. Khóa cửa hàng (Xóa mềm)
    await this.prisma.store.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    // 2. Tự động hạ vai trò của chủ cửa hàng về BUYER (vì cửa hàng đã bị khóa)
    await this.prisma.user.update({
      where: { id: store.ownerId },
      data: { role: Role.BUYER },
    });

    // 3. Gửi email thông báo từ chối / khóa gian hàng cho chủ cửa hàng
    if (store.owner?.email) {
      await this.mailService.sendStoreRejectedOrLockedEmail(
        store.owner.email,
        store.owner.fullName,
        store.name,
        wasPending,
      );
    }

    return { message: 'Đã khóa/xóa cửa hàng và chuyển vai trò chủ shop về người mua thành công' };
  }
}





