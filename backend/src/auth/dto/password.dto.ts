import { IsEmail, IsNotEmpty, IsString, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ForgotPasswordDto {
  @ApiProperty({ example: 'user@example.com' })
  @IsEmail({}, { message: 'Email không đúng định dạng' })
  @IsNotEmpty({ message: 'Vui lòng nhập địa chỉ email' })
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString({ message: 'Mã xác thực không hợp lệ' })
  @IsNotEmpty({ message: 'Thiếu mã xác thực đặt lại mật khẩu' })
  token!: string;

  @ApiProperty({ example: 'newpassword123' })
  @IsString({ message: 'Mật khẩu mới phải là chuỗi ký tự' })
  @MinLength(6, { message: 'Mật khẩu phải có ít nhất 6 ký tự' })
  @IsNotEmpty({ message: 'Vui lòng nhập mật khẩu mới' })
  newPassword!: string;
}
