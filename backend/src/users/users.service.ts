import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { CloudinaryService } from '../cloudinary/cloudinary.service'; // 1. Import CloudinaryService
import { MailService } from '../mail/mail.service';
import { Role } from '../auth/role.enum';
import * as bcrypt from 'bcrypt';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService, // 2. Tiêm CloudinaryService vào constructor
    private readonly mailService: MailService,
  ) {}

  private readonly REGION_MARKER = ' || [GHN_USER_REGION]:';

  // Bóc tách địa chỉ hiển thị sạch & mã khu vực GHN đã lưu kèm trong users.address (không đổi DB Schema)
  private parseStoredUserAddress(rawAddress?: string | null) {
    const raw = (rawAddress || '').trim();
    const idx = raw.indexOf(this.REGION_MARKER);
    if (idx === -1) {
      return {
        address: rawAddress ?? null,
        shippingRegion: null as {
          provinceId: number;
          districtId: number;
          wardCode: string;
          streetDetail: string;
        } | null,
      };
    }

    const cleanAddress = raw.slice(0, idx).trim();
    const meta = raw.slice(idx + this.REGION_MARKER.length);
    const [pIdStr, dIdStr, wardCode, ...streetParts] = meta.split('|');
    const provinceId = Number(pIdStr);
    const districtId = Number(dIdStr);
    const cleanWardCode = (wardCode || '').trim();
    const streetDetail = streetParts.join('|').trim();

    if (provinceId && districtId && cleanWardCode) {
      return {
        address: cleanAddress,
        shippingRegion: {
          provinceId,
          districtId,
          wardCode: cleanWardCode,
          streetDetail,
        },
      };
    }

    return { address: cleanAddress, shippingRegion: null };
  }

  private formatUserProfile<T extends { address?: string | null }>(user: T) {
    const parsed = this.parseStoredUserAddress(user.address);
    return {
      ...user,
      address: parsed.address,
      shippingRegion: parsed.shippingRegion,
    };
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        address: true,
        avatarUrl: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    return this.formatUserProfile(user);
  }

  // 3. Nhận thêm tham số file ảnh từ Controller
  async updateProfile(userId: string, updateUserDto: UpdateUserDto, file?: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
    });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    let avatarUrl = user.avatarUrl;
    if (file) {
      const uploadResult = await this.cloudinary.uploadImage(file);
      avatarUrl = uploadResult.secure_url || uploadResult.url;
    }

    // Bóc tách tường minh các trường được phép sửa, tuyệt đối không lấy 'role'
    const {
      fullName,
      phone,
      address,
      provinceId,
      districtId,
      wardCode,
      streetDetail,
    } = updateUserDto;

    // Chuẩn hóa số điện thoại: không ghi chuỗi rỗng "" vào cột unique phone, kiểm tra trùng trước khi lưu
    const normalizedPhone = phone !== undefined ? phone.trim() : undefined;
    const phoneToSave = normalizedPhone ? normalizedPhone : undefined;
    if (phoneToSave && phoneToSave !== user.phone) {
      const existingPhoneUser = await this.prisma.user.findUnique({
        where: { phone: phoneToSave },
        select: { id: true },
      });
      if (existingPhoneUser && existingPhoneUser.id !== userId) {
        throw new BadRequestException(
          'Số điện thoại này đã được sử dụng bởi tài khoản khác!',
        );
      }
    }

    let nextStoredAddress: string | undefined = undefined;
    const existingParsed = this.parseStoredUserAddress(user.address);
    const cleanIncomingAddress =
      address !== undefined
        ? this.parseStoredUserAddress(address).address || ''
        : undefined;

    if (provinceId && districtId && wardCode) {
      const displayAddress =
        cleanIncomingAddress !== undefined
          ? cleanIncomingAddress
          : existingParsed.address || '';
      const cleanStreet = (streetDetail || '').replace(/\|/g, ' ').trim();
      nextStoredAddress = `${displayAddress}${this.REGION_MARKER}${Number(provinceId)}|${Number(districtId)}|${wardCode.trim()}|${cleanStreet}`;
    } else if (cleanIncomingAddress !== undefined) {
      // Nếu địa chỉ chữ không thay đổi so với trước, giữ nguyên mã vùng GHN đã lưu trong DB
      if (
        existingParsed.shippingRegion &&
        cleanIncomingAddress.trim() === (existingParsed.address || '').trim()
      ) {
        nextStoredAddress = user.address ?? cleanIncomingAddress;
      } else {
        nextStoredAddress = cleanIncomingAddress;
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(fullName !== undefined ? { fullName: fullName.trim() } : {}),
        ...(phoneToSave !== undefined ? { phone: phoneToSave } : {}),
        ...(nextStoredAddress !== undefined ? { address: nextStoredAddress } : {}),
        ...(avatarUrl ? { avatarUrl } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        address: true,
        avatarUrl: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return this.formatUserProfile(updated);
  }

  async findAll() {
    return this.prisma.user.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

    async updateRole(id: string, updateRoleDto: UpdateRoleDto, currentAdminId?: string) {
    // 1. CẤM TUYỆT ĐỐI việc nâng người dùng thành Quản trị viên (ADMIN) qua giao diện này
    if (updateRoleDto.role === Role.ADMIN) {
      throw new BadRequestException('Bảo mật: Không được phép cấp quyền Quản trị viên từ giao diện này!');
    }

    // 2. Chặn Admin tự hạ quyền của chính mình
    if (currentAdminId && id === currentAdminId) {
      throw new BadRequestException('Bạn không thể tự hạ quyền Quản trị viên của chính mình!');
    }

    const user = await this.prisma.user.findUnique({
      where: { id, deletedAt: null },
    });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    // 3. Nếu muốn nâng lên SELLER: Bắt buộc người đó phải có hồ sơ gian hàng đang tồn tại (chưa bị khóa/xóa mềm)
    let approvedStoreName: string | null = null;
    if (updateRoleDto.role === Role.SELLER) {
      const store = await this.prisma.store.findUnique({
        where: { ownerId: id },
      });
      if (!store || store.deletedAt !== null) {
        throw new BadRequestException(
          'Người dùng này chưa có hồ sơ gian hàng hợp lệ hoặc gian hàng đã bị khóa, không thể cấp quyền Người bán!',
        );
      }
      approvedStoreName = store.name;
    }

    const updatedUser = await this.prisma.user.update({
      where: { id },
      data: { role: updateRoleDto.role },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
      },
    });

    // 4. Nếu vừa phê duyệt nâng từ BUYER lên SELLER -> Gửi email chúc mừng chủ shop
    if (
      user.role !== Role.SELLER &&
      updateRoleDto.role === Role.SELLER &&
      approvedStoreName
    ) {
      await this.mailService.sendStoreApprovedEmail(
        updatedUser.email,
        updatedUser.fullName,
        approvedStoreName,
      );
    }

    return updatedUser;
  }

  async remove(id: string, currentAdminId?: string) {
    // Chặn Admin tự khóa tài khoản của chính mình
    if (currentAdminId && id === currentAdminId) {
      throw new BadRequestException('Quản trị viên không thể tự khóa tài khoản của chính mình!');
    }

    // Kèm thông tin gian hàng để tự động khóa luôn gian hàng nếu người dùng là Người bán
    const user = await this.prisma.user.findUnique({
      where: { id, deletedAt: null },
      include: {
        store: {
          select: { id: true, name: true, deletedAt: true },
        },
      },
    });
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const now = new Date();
    const activeStore =
      user.store && user.store.deletedAt === null ? user.store : null;

    // Khóa mềm tài khoản + tự động khóa mềm gian hàng liên kết (nếu có) trong 1 transaction
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { deletedAt: now },
      });

      if (activeStore) {
        await tx.store.update({
          where: { id: activeStore.id },
          data: { deletedAt: now },
        });
      }
    });

    // Gửi email thông báo khóa tài khoản cho người dùng
    if (user.email) {
      await this.mailService.sendAccountLockedEmail(
        user.email,
        user.fullName,
        activeStore?.name || null,
      );
    }

    return {
      message: activeStore
        ? 'Đã khóa tài khoản và tự động tạm khóa gian hàng liên kết thành công'
        : 'Đã khóa/xóa người dùng thành công',
    };
  }

  // THÊM MỚI: Đổi mật khẩu chủ động cho người dùng
async changePassword(
  userId: string,
  changePasswordDto: { oldPassword?: string; newPassword?: string },
) {
  const { oldPassword, newPassword } = changePasswordDto;

  if (!oldPassword || !newPassword) {
    throw new BadRequestException('Vui lòng nhập đầy đủ mật khẩu cũ và mật khẩu mới!');
  }

  if (newPassword.length < 6) {
    throw new BadRequestException('Mật khẩu mới phải có ít nhất 6 ký tự!');
  }

  const user = await this.prisma.user.findUnique({
    where: { id: userId, deletedAt: null },
  });

  if (!user) {
    throw new NotFoundException('Không tìm thấy người dùng!');
  }

  // Chặn tài khoản Google thuần (chưa từng tạo mật khẩu)
  if (!user.password) {
    throw new BadRequestException(
      'Tài khoản này đăng nhập bằng Google, vui lòng dùng tính năng Quên mật khẩu để thiết lập!',
    );
  }

  // So sánh mật khẩu cũ bằng Bcrypt
  const isMatch = await bcrypt.compare(oldPassword, user.password);
  if (!isMatch) {
    throw new BadRequestException('Mật khẩu hiện tại không chính xác!');
  }

  if (oldPassword === newPassword) {
    throw new BadRequestException('Mật khẩu mới không được trùng với mật khẩu cũ!');
  }

  // Băm mật khẩu mới an toàn
  const hashedPassword = await bcrypt.hash(newPassword, 10);

  await this.prisma.user.update({
    where: { id: userId },
    data: { password: hashedPassword },
  });

  return { message: 'Đổi mật khẩu thành công!' };
}
}