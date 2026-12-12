import { IsString, IsOptional, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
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

  @ApiPropertyOptional({ example: 201, description: 'Mã Tỉnh/TP theo GHN' })
  @Type(() => Number)
  @IsNumber({}, { message: 'Mã Tỉnh/Thành phố không hợp lệ' })
  @IsOptional()
  provinceId?: number;

  @ApiPropertyOptional({ example: 1484, description: 'Mã Quận/Huyện theo GHN' })
  @Type(() => Number)
  @IsNumber({}, { message: 'Mã Quận/Huyện không hợp lệ' })
  @IsOptional()
  districtId?: number;

  @ApiPropertyOptional({ example: '1A0105', description: 'Mã Phường/Xã theo GHN' })
  @IsString({ message: 'Mã Phường/Xã không hợp lệ' })
  @IsOptional()
  wardCode?: string;

  @ApiPropertyOptional({ example: 'Số nhà 55, đường Đội Cấn' })
  @IsString({ message: 'Địa chỉ chi tiết phải là chuỗi ký tự' })
  @IsOptional()
  streetDetail?: string;

  @ApiPropertyOptional({ example: 'https://link.com/avatar.jpg' })
  @IsString({ message: 'Đường dẫn ảnh đại diện không hợp lệ' })
  @IsOptional()
  avatarUrl?: string;
}
