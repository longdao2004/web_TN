import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { MailService } from '../mail/mail.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Role } from '../auth/role.enum';
import {
  isCertificateVisibleToBuyer,
  packCertificateName,
  parseCertificate,
} from '../certificates/certificate-meta.helper';
import { formatStoreWithRegion } from '../shipping/store-region.helper';
import { evaluateStoreTrust } from '../stores/store-trust.helper';
import {
  formatProductModeration,
  packProductRejectReason,
  stripProductModerationMeta,
} from './product-moderation.helper';

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly mailService: MailService,
  ) {}

  // 1. TẠO SẢN PHẨM MỚI (Tự động gán storeId theo tài khoản Seller)
    // 1. TẠO SẢN PHẨM MỚI (Tự động gán storeId theo tài khoản Seller)
  async create(
    createProductDto: CreateProductDto,
    userId: string,
    userRole: Role,
  ) {
    let storeId = createProductDto.storeId;

    // Nếu là Seller, bắt buộc lấy storeId của chính họ để tránh gán nhầm sang shop khác
    if (userRole === Role.SELLER) {
      const store = await this.prisma.store.findUnique({
        where: { ownerId: userId },
      });
      if (!store) {
        throw new ForbiddenException('Bạn chưa có cửa hàng để tạo sản phẩm!');
      }
      storeId = store.id;
    }

    const {
      harvestDate,
      expiryDate,
      quantity,
      price,
      originalPrice,
      categoryId,
      storeId: _, //  BÓC TÁCH storeId RA ĐỂ KHÔNG BỊ LỌT VÀO productData
      specification,
      storageCondition,
      ...productData
    } = createProductDto;

    // Kiểm tra hợp lệ giá bán, số lượng nhập, ngày thu hoạch & hạn sử dụng của lô đầu tiên
    const finalPrice = Number(price);
    const finalQuantity = Number(quantity);
    const finalOriginalPrice = originalPrice ? Number(originalPrice) : null;
    if (!Number.isFinite(finalPrice) || finalPrice <= 0) {
      throw new BadRequestException('Giá bán sản phẩm phải lớn hơn 0đ!');
    }
    if (!Number.isInteger(finalQuantity) || finalQuantity < 0) {
      throw new BadRequestException('Số lượng tồn kho phải là số nguyên không âm!');
    }
    const parsedHarvest = new Date(harvestDate);
    const parsedExpiry = new Date(expiryDate);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    if (parsedHarvest.getTime() > endOfToday.getTime()) {
      throw new BadRequestException(
        'Ngày thu hoạch không được lớn hơn ngày hiện tại!',
      );
    }
    if (parsedExpiry.getTime() <= parsedHarvest.getTime()) {
      throw new BadRequestException(
        'Hạn sử dụng phải lớn hơn ngày thu hoạch!',
      );
    }

    // KIỂM DUYỆT SẢN PHẨM: Sản phẩm do Người bán đăng mới mặc định isActive = false (Chờ Admin phê duyệt)
    const isApprovedByDefault = userRole === Role.ADMIN;
    const cleanDescription = stripProductModerationMeta(productData.description);

    const created = await this.prisma.product.create({
      data: {
        ...productData,
        description: cleanDescription,
        isActive: isApprovedByDefault,
        category: { connect: { id: categoryId } },
        store: { connect: { id: storeId } },
        batches: {
          create: {
            harvestDate: new Date(harvestDate),
            expiryDate: new Date(expiryDate),
            quantity: Number(quantity),
            price: finalPrice,
            originalPrice: finalOriginalPrice,
            specification,
            storageCondition,
          },
        },
      },
      include: {
        category: true,
        batches: { orderBy: { createdAt: 'desc' } },
      },
    });

    return formatProductModeration(created);
  }

  // 2. LẤY DANH SÁCH SẢN PHẨM (Tự động lọc sản phẩm đã duyệt cho Người mua; hỗ trợ includeUnapproved cho Seller/Admin)
  findAll(filters?: {
    search?: string;
    categoryId?: string;
    storeId?: string;
    minPrice?: number;
    maxPrice?: number;
    sortBy?: string;
    order?: 'asc' | 'desc';
    includeUnapproved?: boolean;
  }) {
    const whereClause: any = {
      deletedAt: null,
      store: { deletedAt: null }, // Chỉ lấy sản phẩm của gian hàng ĐANG HOẠT ĐỘNG
    };

    // Mặc định phía Người mua chỉ hiển thị sản phẩm đã được Admin phê duyệt (isActive = true)
    if (!filters?.includeUnapproved) {
      whereClause.isActive = true;
    }

    if (filters?.search) {
      whereClause.name = { contains: filters.search, mode: 'insensitive' };
    }
    if (filters?.categoryId) {
      whereClause.categoryId = filters.categoryId;
    }
    if (filters?.storeId) {
      whereClause.storeId = filters.storeId;
    }
    if (filters?.minPrice !== undefined || filters?.maxPrice !== undefined) {
      whereClause.batches = {
        some: {
          expiryDate: { gt: new Date() },
          price: {
            ...(filters.minPrice !== undefined
              ? { gte: filters.minPrice }
              : {}),
            ...(filters.maxPrice !== undefined
              ? { lte: filters.maxPrice }
              : {}),
          },
        },
      };
    }

    let orderByClause: any = { createdAt: 'desc' };
    if (filters?.sortBy === 'price') {
      orderByClause = undefined;
    } else if (filters?.sortBy === 'bestseller' || filters?.sortBy === 'rating') {
      orderByClause = { soldCount: filters.order || 'desc' };
    } else if (filters?.sortBy === 'newest') {
      orderByClause = { createdAt: 'desc' };
    }

    return this.prisma.product
      .findMany({
        where: whereClause,
        include: {
          category: true,
          store: {
            include: {
              owner: {
                select: { id: true, fullName: true, email: true },
              },
              _count: {
                select: { products: { where: { deletedAt: null } } },
              },
            },
          },
          // Chỉ lấy đánh giá chưa bị xóa mềm để tính điểm sao chính xác
          reviews: {
            where: { deletedAt: null },
            select: { id: true, rating: true },
          },
          certificates: true,
          // Lấy thêm orderItems (loại trừ đơn đã hủy) để tính chính xác số lượng đã bán của từng lô
          batches: {
            orderBy: { createdAt: 'desc' },
            include: {
              orderItems: {
                where: {
                  order: { status: { not: 'CANCELLED' } },
                },
                select: { quantity: true },
              },
            },
          },
        },
        orderBy: orderByClause,
      })
      .then((products) => {
        const now = Date.now();
        // Bảo vệ phía Backend: với Người mua (!includeUnapproved), tự động ẩn sản phẩm chưa có lô hoặc lô mới nhất đã hết hạn
        const visibleProducts = filters?.includeUnapproved
          ? products
          : products.filter((p) => {
              const latestBatch = p.batches?.[0];
              return Boolean(
                latestBatch &&
                  new Date(latestBatch.expiryDate).getTime() > now,
              );
            });

        const mapped = visibleProducts.map((p) => {
          const parsedCerts = (p.certificates || []).map((c) =>
            parseCertificate(c),
          );
          // Phía Người mua chỉ hiển thị chứng nhận đã duyệt, đủ hồ sơ (cơ quan cấp, hạn, ảnh thật) và còn hiệu lực
          const visibleCerts = filters?.includeUnapproved
            ? parsedCerts
            : parsedCerts.filter((c) => isCertificateVisibleToBuyer(c));

          // Tính số lượng đã bán riêng cho từng lô hàng (không đụng đến product.soldCount tích lũy)
          const batchesWithSold = (p.batches || []).map((b: any) => {
            const { orderItems, ...batchData } = b;
            const batchSoldCount = (orderItems || []).reduce(
              (sum: number, oi: any) => sum + (oi.quantity || 0),
              0,
            );
            return {
              ...batchData,
              soldCount: batchSoldCount,
            };
          });

          // Lô mới nhất đứng đầu danh sách -> nếu vừa nhập lô mới thì latestBatchSoldCount = 0
          const latestBatchSoldCount = batchesWithSold[0]?.soldCount ?? 0;

          return formatProductModeration({
            ...p,
            batches: batchesWithSold,
            latestBatchSoldCount,
            store: p.store ? formatStoreWithRegion(p.store) : p.store,
            certificates: visibleCerts,
          });
        });
        if (filters?.sortBy === 'price') {
          return mapped.sort((a, b) => {
            const priceA = a.batches?.[0]?.price || 0;
            const priceB = b.batches?.[0]?.price || 0;
            return filters.order === 'desc' ? priceB - priceA : priceA - priceB;
          });
        }
        return mapped;
      });
  }

  // 3. XEM CHI TIẾT SẢN PHẨM (Chặn xem chi tiết nếu Gian hàng sở hữu sản phẩm đã bị khóa/xóa)
  async findOne(id: string) {
    const product = await this.prisma.product.findFirst({
      where: { 
        id, 
        deletedAt: null,
        store: { deletedAt: null }, // <-- Không hiển thị nếu gian hàng đã bị khóa
      },
      include: {
        // Kèm orderItems chưa hủy để tính đúng lượt bán của riêng lô mới nhất
        batches: {
          orderBy: { createdAt: 'desc' },
          include: {
            orderItems: {
              where: {
                order: { status: { not: 'CANCELLED' } },
              },
              select: { quantity: true },
            },
          },
        },
        category: true,
        store: {
          include: {
            _count: {
              select: { products: { where: { deletedAt: null } } },
            },
            // Lấy sản phẩm kèm lô mới nhất, đánh giá, chứng nhận và đơn hàng để đánh giá uy tín cửa hàng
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
        },
        // Chỉ hiển thị các đánh giá chưa bị xóa mềm
        reviews: {
          where: { deletedAt: null },
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                avatarUrl: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        },
        certificates: true,
      },
    });

    if (!product) {
      throw new NotFoundException('Sản phẩm không tồn tại hoặc gian hàng đã ngừng kinh doanh!');
    }

    // Trang chi tiết sản phẩm phía Người mua chỉ hiển thị chứng nhận đã duyệt, đủ hồ sơ và còn hạn hiệu lực
    const approvedCertificates = (product.certificates || [])
      .map((c) => parseCertificate(c))
      .filter((c) => isCertificateVisibleToBuyer(c));

    // Tính lượt bán riêng của từng lô và lấy lượt bán của lô mới nhất
    const batchesWithSold = (product.batches || []).map((b: any) => {
      const { orderItems, ...batchData } = b;
      const batchSoldCount = (orderItems || []).reduce(
        (sum: number, oi: any) => sum + (oi.quantity || 0),
        0,
      );
      return {
        ...batchData,
        soldCount: batchSoldCount,
      };
    });
    const latestBatchSoldCount = batchesWithSold[0]?.soldCount ?? 0;

    // Đồng bộ số lượng sản phẩm, điểm sao thật và nhãn "Cửa hàng uy tín" cho khung Thông tin cửa hàng
    let formattedStore: any = product.store;
    if (product.store) {
      const { products: storeProducts, orders: storeOrders, ...storeRest } =
        product.store as any;
      const trust = evaluateStoreTrust({
        products: storeProducts,
        orders: storeOrders,
      });
      formattedStore = formatStoreWithRegion({
        ...storeRest,
        _count: { ...storeRest._count, products: trust.activeProductsCount },
        rating: trust.rating,
        reviewsCount: trust.reviewsCount,
        isTrusted: trust.isTrusted,
        trustMetrics: trust.trustMetrics,
      });
    }

    return formatProductModeration({
      ...product,
      batches: batchesWithSold,
      latestBatchSoldCount,
      store: formattedStore,
      certificates: approvedCertificates,
    });
  }

  // 4. CẬP NHẬT SẢN PHẨM (Kiểm tra quyền sở hữu BOLA/IDOR)
  async update(
    id: string,
    updateProductDto: UpdateProductDto,
    userId: string,
    userRole: Role,
    file?: any,
  ) {
    const product = await this.prisma.product.findUnique({
      where: { id, deletedAt: null },
      include: { store: true },
    });
    if (!product) {
      throw new NotFoundException('Sản phẩm không tồn tại!');
    }

    // BẢO MẬT: Chỉ chủ shop sở hữu hoặc ADMIN mới được sửa sản phẩm này
    if (userRole !== Role.ADMIN && product.store.ownerId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền chỉnh sửa sản phẩm này!',
      );
    }

    const {
      price,
      originalPrice,
      quantity,
      stock,
      harvestDate,
      expiryDate,
      categoryId,
      storeId,
      specification,
      storageCondition,
      ...productData
    } = updateProductDto as any;

    let imageUrl = undefined;
    if (file) {
      const uploadResult = await this.cloudinary.uploadImage(file);
      imageUrl = uploadResult.secure_url || uploadResult.url;
    }

    const batchUpdateData: any = {};
    if (price !== undefined) {
      const parsedPrice = Number(price);
      if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        throw new BadRequestException('Giá bán sản phẩm phải lớn hơn 0đ!');
      }
      batchUpdateData.price = parsedPrice;
    }
    if (originalPrice !== undefined)
      batchUpdateData.originalPrice =
        originalPrice && Number(originalPrice) > 0
          ? Number(originalPrice)
          : null;
    const finalQuantity = quantity !== undefined ? quantity : stock;
    if (finalQuantity !== undefined) {
      const parsedQty = Number(finalQuantity);
      if (!Number.isInteger(parsedQty) || parsedQty < 0) {
        throw new BadRequestException('Số lượng tồn kho phải là số nguyên không âm!');
      }
      batchUpdateData.quantity = parsedQty;
    }
    if (harvestDate) {
      const parsedHarvest = new Date(harvestDate);
      const endOfToday = new Date();
      endOfToday.setHours(23, 59, 59, 999);
      if (parsedHarvest.getTime() > endOfToday.getTime()) {
        throw new BadRequestException(
          'Ngày thu hoạch không được lớn hơn ngày hiện tại!',
        );
      }
      batchUpdateData.harvestDate = parsedHarvest;
    }
    if (expiryDate) {
      const parsedExpiry = new Date(expiryDate);
      if (
        batchUpdateData.harvestDate &&
        parsedExpiry.getTime() <= batchUpdateData.harvestDate.getTime()
      ) {
        throw new BadRequestException(
          'Hạn sử dụng phải lớn hơn ngày thu hoạch!',
        );
      }
      batchUpdateData.expiryDate = parsedExpiry;
    }
    if (specification !== undefined)
      batchUpdateData.specification = specification;
    if (storageCondition !== undefined)
      batchUpdateData.storageCondition = storageCondition;

    // BẢO MẬT KIỂM DUYỆT: Người bán không được tự bật isActive = true để vượt kiểm duyệt
    if (userRole !== Role.ADMIN) {
      delete productData.isActive;
    }

    // Nếu sản phẩm đang bị từ chối và Người bán chỉnh sửa lại -> tự động xóa lý do từ chối cũ, đưa về Chờ duyệt lại
    if (productData.description !== undefined) {
      productData.description = stripProductModerationMeta(productData.description);
    } else if (!product.isActive) {
      productData.description = stripProductModerationMeta(product.description);
    }

    // 1. Cập nhật thông tin cơ bản sản phẩm
    const updatedProduct = await this.prisma.product.update({
      where: { id },
      data: {
        ...productData,
        ...(imageUrl ? { imageUrl } : {}),
        ...(categoryId ? { category: { connect: { id: categoryId } } } : {}),
      },
    });

    // 2. Cập nhật lô hàng mới nhất
    if (Object.keys(batchUpdateData).length > 0) {
      const latestBatch = await this.prisma.productBatch.findFirst({
        where: { productId: id },
        orderBy: { createdAt: 'desc' },
      });
      if (latestBatch) {
        await this.prisma.productBatch.update({
          where: { id: latestBatch.id },
          data: batchUpdateData,
        });
      }
    }

    return formatProductModeration(updatedProduct);
  }

  // 4B. ADMIN KIỂM DUYỆT SẢN PHẨM (PHÊ DUYỆT HOẶC TỪ CHỐI KÈM LÝ DO)
  async moderate(
    id: string,
    action: 'APPROVE' | 'REJECT',
    reason?: string,
    approveCertificates?: boolean,
  ) {
    const product = await this.prisma.product.findUnique({
      where: { id, deletedAt: null },
      include: {
        certificates: true,
        store: {
          include: {
            owner: { select: { fullName: true, email: true } },
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException('Sản phẩm không tồn tại!');
    }

    // Nếu sản phẩm đã bị từ chối, Admin không thể kiểm duyệt tiếp cho tới khi Seller chỉnh sửa & gửi lại
    const currentStatus = formatProductModeration(product).moderationStatus;
    if (currentStatus === 'REJECTED') {
      throw new BadRequestException(
        'Sản phẩm này đã bị từ chối. Vui lòng chờ người bán chỉnh sửa và gửi duyệt lại!',
      );
    }

    if (action !== 'APPROVE' && action !== 'REJECT') {
      throw new BadRequestException('Hành động kiểm duyệt không hợp lệ!');
    }

    if (action === 'REJECT' && !reason?.trim()) {
      throw new BadRequestException(
        'Vui lòng nhập lý do từ chối để người bán biết cần chỉnh sửa gì!',
      );
    }

    // Nếu APPROVE: bật isActive = true & xóa cờ từ chối cũ
    // Nếu REJECT : giữ isActive = false & gắn lý do từ chối vào description
    const isApproved = action === 'APPROVE';
    const nextDescription = isApproved
      ? stripProductModerationMeta(product.description)
      : packProductRejectReason(product.description, reason!.trim());

    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        isActive: isApproved,
        description: nextDescription,
      },
      include: {
        category: true,
        store: true,
        batches: { orderBy: { createdAt: 'desc' } },
      },
    });

    // Nếu Admin duyệt sản phẩm VÀ chọn duyệt gộp luôn các chứng nhận đang chờ của sản phẩm này
    if (isApproved && approveCertificates && product.certificates?.length > 0) {
      for (const cert of product.certificates) {
        const parsedCert = parseCertificate(cert);
        if (parsedCert.moderationStatus === 'PENDING') {
          await this.prisma.certificate.update({
            where: { id: cert.id },
            data: {
              name: packCertificateName(
                parsedCert.name,
                parsedCert.issuer,
                parsedCert.expiryDate,
                'APPROVED',
                null,
              ),
            },
          });
        }
      }
    }

    // Gửi email thông báo kết quả kiểm duyệt về cho chủ cửa hàng
    if (product.store?.owner?.email) {
      await this.mailService.sendProductModerationEmail(
        product.store.owner.email,
        product.store.owner.fullName,
        product.name,
        isApproved,
        reason?.trim() || null,
      );
    }

    return formatProductModeration(updated);
  }

  // 5. XÓA MỀM SẢN PHẨM (Kiểm tra quyền sở hữu BOLA/IDOR)
  async remove(id: string, userId: string, userRole: Role) {
    const product = await this.prisma.product.findUnique({
      where: { id, deletedAt: null },
      include: { store: true },
    });
    if (!product) {
      throw new NotFoundException('Sản phẩm không tồn tại!');
    }

    // BẢO MẬT: Chỉ chủ shop sở hữu hoặc ADMIN mới được xóa sản phẩm này
    if (userRole !== Role.ADMIN && product.store.ownerId !== userId) {
      throw new ForbiddenException('Bạn không có quyền xóa sản phẩm này!');
    }

    return this.prisma.product.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}