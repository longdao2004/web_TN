import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { RegisterDto, RegisterSellerDto, LoginDto } from './dto/auth.dto';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password.dto';
import { MailService } from '../mail/mail.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mailService: MailService,
  ) {}

  /**
   * ĐĂNG KÝ BẰNG EMAIL
   */
  async register(registerDto: RegisterDto) {
    // Chuẩn hóa email chữ thường và kiểm tra trùng email + số điện thoại trước khi tạo tài khoản
    const email = registerDto.email.trim().toLowerCase();
    const phone = registerDto.phone?.trim() || undefined;

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });
    if (existingUser) {
      throw new BadRequestException('Email này đã được sử dụng!');
    }

    if (phone) {
      const existingPhone = await this.prisma.user.findUnique({
        where: { phone },
      });
      if (existingPhone) {
        throw new BadRequestException('Số điện thoại này đã được sử dụng!');
      }
    }

    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(registerDto.password, saltRounds);

    const user = await this.prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        fullName: registerDto.fullName.trim(),
        role: 'BUYER',
        phone,
      },
    });

    // Bổ sung: Gọi MailService để gửi email chào mừng sau khi đăng ký thành công
    await this.mailService.sendWelcomeEmail(user.email, user.fullName);

    return { message: 'Đăng ký tài khoản thành công!', userId: user.id };
  }

  /**
   * ĐĂNG KÝ NGƯỜI BÁN + MỞ GIAN HÀNG (1 BƯỚC TẠI KÊNH NGƯỜI BÁN)
   */
  async registerSeller(dto: RegisterSellerDto) {
    const email = dto.email.trim().toLowerCase();
    const phone = dto.phone.trim();

    const existingEmail = await this.prisma.user.findUnique({
      where: { email },
    });
    if (existingEmail) {
      throw new BadRequestException('Email này đã được sử dụng!');
    }

    const existingPhone = await this.prisma.user.findUnique({
      where: { phone },
    });
    if (existingPhone) {
      throw new BadRequestException('Số điện thoại này đã được sử dụng!');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    // Tạo đồng thời tài khoản (tạm role BUYER chờ Admin duyệt) và Gian hàng trong 1 transaction
    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          password: hashedPassword,
          fullName: dto.fullName.trim(),
          phone,
          address: dto.storeAddress.trim(),
          role: 'BUYER',
        },
      });

      const store = await tx.store.create({
        data: {
          name: dto.storeName.trim(),
          address: dto.storeAddress.trim(),
          phone,
          email,
          description: dto.storeDescription?.trim() || '',
          ownerId: user.id,
        },
      });

      return { user, store };
    });

    try {
      await this.mailService.sendSellerRegistrationEmail(
        result.user.email,
        result.user.fullName,
        result.store.name,
      );
    } catch {
      // Bỏ qua lỗi gửi email để không làm gián đoạn quá trình đăng ký
    }

    return {
      message:
        'Đăng ký mở gian hàng thành công! Hồ sơ của bạn đang chờ Quản trị viên phê duyệt.',
      userId: result.user.id,
      storeId: result.store.id,
    };
  }

  /**
   * ĐĂNG NHẬP BẰNG EMAIL
   */
  async login(loginDto: LoginDto) {
    const email = loginDto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        store: {
          select: { id: true, deletedAt: true },
        },
      },
    });

    // Nếu user đăng ký bằng Google (password = null) mà cố login thường sẽ bị từ chối
    if (!user || !user.password || user.deletedAt !== null) {
      throw new UnauthorizedException(
        'Email hoặc mật khẩu không chính xác hoặc tài khoản đã bị khóa!',
      );
    }

    const isPasswordValid = await bcrypt.compare(
      loginDto.password,
      user.password,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác!');
    }

    const payload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = this.jwtService.sign(payload);

    return {
      message: 'Đăng nhập thành công!',
      accessToken: accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        hasStore: Boolean(user.store && user.store.deletedAt === null),
      },
    };
  }

  /**
   * ĐĂNG NHẬP / ĐĂNG KÝ BẰNG GOOGLE
   */
  async googleLogin(reqUser: any) {
    if (!reqUser) {
      throw new BadRequestException('Không tìm thấy dữ liệu từ Google');
    }

    // Kiểm tra xem user đã tồn tại chưa (kèm store để trả đồng bộ trường hasStore như login thường)
    const normalizedEmail = String(reqUser.email || '').trim().toLowerCase();
    let user: any = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { store: { select: { id: true, deletedAt: true } } },
    });

    if (user && user.deletedAt !== null) {
      throw new UnauthorizedException('Tài khoản của bạn đã bị khóa hoặc vô hiệu hóa!');
    }

    if (!user) {
      // Nếu chưa, tạo user mới liên kết với Google. (Lưu ý: password bị bỏ trống)
      user = await this.prisma.user.create({
        data: {
          email: reqUser.email,
          fullName: reqUser.fullName,
          googleId: reqUser.googleId,
          avatarUrl: reqUser.avatarUrl,
          role: 'BUYER',
        },
      });
      // Bổ sung: Gửi email chào mừng cho user đăng ký qua Google
      await this.mailService.sendWelcomeEmail(user.email, user.fullName);
    } else if (!user.googleId) {
      // Nếu user đã đăng ký bằng Email thường, cập nhật thêm googleId vào DB
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { googleId: reqUser.googleId },
      });
    }

    // Tạo JWT token trả về cho Client
    const payload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = this.jwtService.sign(payload);

    return {
      message: 'Đăng nhập Google thành công!',
      accessToken: accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        hasStore: Boolean(user.store && user.store.deletedAt === null),
      },
    };
  }

  /**
   * QUÊN MẬT KHẨU
   */
  async forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    const email = forgotPasswordDto.email.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
    });

    if (!user) {
      // Vì lý do bảo mật, không trả về lỗi "không tìm thấy email" để tránh bị dò quét email
      return {
        message:
          'Nếu email tồn tại, link khôi phục mật khẩu sẽ được gửi đến hộp thư của bạn.',
      };
    }

    // Tạo chuỗi token ngẫu nhiên và lưu vào Database
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpires = new Date(Date.now() + 15 * 60 * 1000); // Có hiệu lực 15 phút

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        resetPasswordToken: resetToken,
        resetPasswordExpires: resetTokenExpires,
      },
    });

    // Bổ sung: Gửi email chứa token khôi phục
    await this.mailService.sendForgotPasswordEmail(user.email, resetToken);

    return {
      message:
        'Nếu email tồn tại, link khôi phục mật khẩu sẽ được gửi đến hộp thư của bạn.',
    };
  }

  /**
   * ĐẶT LẠI MẬT KHẨU
   */
  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    // Tìm user chưa bị khóa mềm sở hữu token còn hạn
    const user = await this.prisma.user.findFirst({
      where: {
        deletedAt: null,
        resetPasswordToken: resetPasswordDto.token,
        resetPasswordExpires: { gt: new Date() }, // Điều kiện: Hạn phải lớn hơn thời gian hiện tại
      },
    });

    if (!user) {
      throw new BadRequestException(
        'Đường dẫn khôi phục mật khẩu không hợp lệ hoặc đã hết hạn.',
      );
    }

    // Mã hóa mật khẩu mới và cập nhật DB, đồng thời xóa token
    const saltRounds = 10;
    const hashedPassword = await bcrypt.hash(
      resetPasswordDto.newPassword,
      saltRounds,
    );

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        resetPasswordToken: null,
        resetPasswordExpires: null,
      },
    });

    return {
      message:
        'Cập nhật mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',
    };
  }
}
