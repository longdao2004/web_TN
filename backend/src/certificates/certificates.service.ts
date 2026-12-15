import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { MailService } from '../mail/mail.service';
import { CreateCertificateDto } from './dto/create-certificate.dto';
import { UpdateCertificateDto } from './dto/update-certificate.dto';
import { Role } from '../auth/role.enum';
import {
  isCertificateVisibleToBuyer,
  packCertificateName,
  parseCertificate,
} from './certificate-meta.helper';

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
    private readonly mailService: MailService,
  ) {}

  /**
   * Tạo chứng nhận mới cho sản phẩm.
   * - Hỗ trợ upload file ảnh giấy chứng nhận thật lên Cloudinary.
   * - Chứng nhận do Người bán thêm mặc định ở trạng thái PENDING (Chờ Admin kiểm duyệt).
   */
  async create(
    userId: string,
    userRole: string,
    createCertificateDto: CreateCertificateDto,
    file?: any,
  ) {
    const product = await this.prisma.product.findUnique({
      where: { id: createCertificateDto.productId, deletedAt: null },
      include: { store: true },
    });

    if (!product) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }

    if (userRole !== Role.ADMIN && product.store.ownerId !== userId) {
      throw new ForbiddenException(
        'Bạn không có quyền thêm chứng nhận cho sản phẩm này',
      );
    }

    if (
      createCertificateDto.expiryDate &&
      new Date(createCertificateDto.expiryDate).getTime() <=
        new Date(createCertificateDto.issueDate).getTime()
    ) {
      throw new BadRequestException(
        'Ngày hết hạn chứng nhận phải lớn hơn ngày cấp!',
      );
    }

    // Bắt buộc có ảnh giấy chứng nhận thật (tải file lên Cloudinary hoặc truyền link hợp lệ)
    let finalImageUrl = createCertificateDto.imageUrl?.trim() || '';
    if (file) {
      const uploadResult = await this.cloudinary.uploadImage(file);
      finalImageUrl = uploadResult.secure_url || uploadResult.url;
    }

    if (!finalImageUrl) {
      throw new BadRequestException(
        'Vui lòng tải lên ảnh chụp hoặc bản scan giấy chứng nhận!',
      );
    }

    // Chứng nhận do Seller nộp mặc định PENDING chờ Admin kiểm duyệt
    const initialStatus = userRole === Role.ADMIN ? 'APPROVED' : 'PENDING';
    const packedName = packCertificateName(
      createCertificateDto.name,
      createCertificateDto.issuer,
      createCertificateDto.expiryDate,
      initialStatus,
    );

    const created = await this.prisma.certificate.create({
      data: {
        productId: createCertificateDto.productId,
        name: packedName,
        imageUrl: finalImageUrl,
        issueDate: new Date(createCertificateDto.issueDate),
      },
    });

    return parseCertificate(created);
  }

  /**
   * Lấy danh sách chứng nhận ĐÃ DUYỆT của một sản phẩm (hiển thị phía Người mua).
   */
  async findByProduct(productId: string) {
    const certs = await this.prisma.certificate.findMany({
      where: { productId },
      orderBy: { issueDate: 'desc' },
    });
    return certs
      .map((c) => parseCertificate(c))
      .filter((c) => isCertificateVisibleToBuyer(c));
  }

  /**
   * ADMIN: Lấy toàn bộ danh sách chứng nhận trên sàn để kiểm duyệt.
   */
  async findAllForAdmin() {
    const certs = await this.prisma.certificate.findMany({
      where: {
        product: {
          deletedAt: null,
          store: { deletedAt: null },
        },
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            imageUrl: true,
            isActive: true,
            store: {
              select: {
                id: true,
                name: true,
                owner: { select: { fullName: true, email: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return certs.map((c) => {
      const parsed = parseCertificate(c);
      return {
        ...parsed,
        productName: c.product?.name || 'Nông sản',
        productImage: c.product?.imageUrl || null,
        productIsActive: c.product?.isActive ?? true,
        storeName: c.product?.store?.name || 'Cửa hàng',
        storeOwnerName: c.product?.store?.owner?.fullName || '',
        storeOwnerEmail: c.product?.store?.owner?.email || '',
      };
    });
  }

  /**
   * Cập nhật thông tin hoặc ảnh chứng nhận.
   * Quy tắc chống gian lận: Khi Người bán sửa chứng nhận (kể cả chứng nhận đã duyệt),
   * hệ thống tự động đưa trạng thái về PENDING để Admin kiểm tra xác minh lại.
   */
  async update(
    userId: string,
    userRole: string,
    certificateId: string,
    updateCertificateDto: UpdateCertificateDto,
    file?: any,
  ) {
    const certificate = await this.prisma.certificate.findUnique({
      where: { id: certificateId },
      include: { product: { include: { store: true } } },
    });

    if (!certificate) {
      throw new NotFoundException('Chứng nhận không tồn tại');
    }

    if (
      userRole !== Role.ADMIN &&
      certificate.product.store.ownerId !== userId
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền cập nhật chứng nhận này',
      );
    }

    const existingParsed = parseCertificate(certificate);
    const nextName =
      updateCertificateDto.name !== undefined
        ? updateCertificateDto.name
        : existingParsed.name;
    const nextIssuer =
      updateCertificateDto.issuer !== undefined
        ? updateCertificateDto.issuer
        : existingParsed.issuer;
    const nextExpiryDate =
      updateCertificateDto.expiryDate !== undefined
        ? updateCertificateDto.expiryDate
        : existingParsed.expiryDate;

    const nextIssueDate = updateCertificateDto.issueDate
      ? new Date(updateCertificateDto.issueDate)
      : certificate.issueDate;
    if (
      nextExpiryDate &&
      new Date(nextExpiryDate).getTime() <= new Date(nextIssueDate).getTime()
    ) {
      throw new BadRequestException(
        'Ngày hết hạn chứng nhận phải lớn hơn ngày cấp!',
      );
    }

    // Nếu Seller chỉnh sửa -> tự động quay về PENDING (xóa lý do từ chối cũ) để Admin duyệt lại
    const nextStatus =
      userRole === Role.ADMIN ? existingParsed.moderationStatus : 'PENDING';

    const updateData: any = {
      name: packCertificateName(
        nextName,
        nextIssuer,
        nextExpiryDate,
        nextStatus,
        null,
      ),
    };

    if (file) {
      const uploadResult = await this.cloudinary.uploadImage(file);
      updateData.imageUrl = uploadResult.secure_url || uploadResult.url;
    } else if (updateCertificateDto.imageUrl !== undefined) {
      updateData.imageUrl = updateCertificateDto.imageUrl;
    }

    if (updateCertificateDto.issueDate) {
      updateData.issueDate = new Date(updateCertificateDto.issueDate);
    }

    const updated = await this.prisma.certificate.update({
      where: { id: certificateId },
      data: updateData,
    });

    return parseCertificate(updated);
  }

  /**
   * ADMIN: Phê duyệt hoặc Từ chối (kèm lý do) một chứng nhận chất lượng.
   */
  async moderate(
    certificateId: string,
    action: 'APPROVE' | 'REJECT',
    reason?: string,
  ) {
    const certificate = await this.prisma.certificate.findUnique({
      where: { id: certificateId },
      include: {
        product: {
          include: {
            store: {
              include: {
                owner: { select: { fullName: true, email: true } },
              },
            },
          },
        },
      },
    });

    if (!certificate) {
      throw new NotFoundException('Chứng nhận không tồn tại');
    }

    if (action === 'REJECT' && !reason?.trim()) {
      throw new BadRequestException(
        'Vui lòng nhập lý do từ chối chứng nhận để người bán chỉnh sửa!',
      );
    }

    const parsed = parseCertificate(certificate);

    // Nếu chứng nhận đã bị từ chối, bắt buộc Seller cập nhật/gửi lại trước khi Admin kiểm duyệt tiếp
    if (parsed.moderationStatus === 'REJECTED') {
      throw new BadRequestException(
        'Chứng nhận này đã bị từ chối. Vui lòng chờ người bán chỉnh sửa và gửi duyệt lại!',
      );
    }

    const isApproved = action === 'APPROVE';
    const nextPackedName = packCertificateName(
      parsed.name,
      parsed.issuer,
      parsed.expiryDate,
      isApproved ? 'APPROVED' : 'REJECTED',
      isApproved ? null : reason!.trim(),
    );

    const updated = await this.prisma.certificate.update({
      where: { id: certificateId },
      data: { name: nextPackedName },
    });

    // Gửi email thông báo kết quả duyệt chứng nhận tới chủ cửa hàng
    const owner = certificate.product?.store?.owner;
    if (owner?.email) {
      await this.mailService.sendCertificateModerationEmail(
        owner.email,
        owner.fullName,
        parsed.name,
        certificate.product?.name || 'Nông sản',
        isApproved,
        reason?.trim() || null,
      );
    }

    return parseCertificate(updated);
  }

  /**
   * Xóa chứng nhận (Chủ cửa hàng hoặc Admin).
   */
  async remove(userId: string, userRole: string, certificateId: string) {
    const certificate = await this.prisma.certificate.findUnique({
      where: { id: certificateId },
      include: { product: { include: { store: true } } },
    });

    if (!certificate) {
      throw new NotFoundException('Chứng nhận không tồn tại');
    }

    if (
      certificate.product.store.ownerId !== userId &&
      userRole !== Role.ADMIN
    ) {
      throw new ForbiddenException('Bạn không có quyền xóa chứng nhận này');
    }

    await this.prisma.certificate.delete({
      where: { id: certificateId },
    });

    return { message: 'Xóa chứng nhận thành công' };
  }
}
