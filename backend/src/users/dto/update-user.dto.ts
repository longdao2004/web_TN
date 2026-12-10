import { IsString, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateUserDto {
  @ApiPropertyOptional({ example: 'Nguyễn Văn A' })
  @IsString({ message: 'Họ và tên phải là chuỗi ký tự' })
  @IsOptional()
  fullName?: string;

  @ApiPropertyOptional({ example: '0987654321' })
  @IsString({ message: 'Số điện thoại phải là chuỗi ký tự' })
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({ example: '123 Đường ABC, Quận X' })
  @IsString({ message: 'Địa chỉ phải là chuỗi ký tự' })
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({ example: 'https://link.com/avatar.jpg' })
  @IsString({ message: 'Đường dẫn ảnh đại diện không hợp lệ' })
  @IsOptional()
  avatarUrl?: string;
}
