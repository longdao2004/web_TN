import { IsString, IsOptional, IsNotEmpty, IsNumber } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateStoreDto {
  @ApiProperty({ example: 'Nông sản sạch Sapa' })
  @IsString({ message: 'Tên cửa hàng phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Tên cửa hàng không được để trống' })
  name!: string;

  @ApiPropertyOptional({ example: 'Chuyên cung cấp rau củ quả tươi từ Sapa' })
  @IsString({ message: 'Mô tả cửa hàng phải là chuỗi ký tự' })
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ example: 'https://link.com/logo.jpg' })
  @IsString({ message: 'Đường dẫn ảnh đại diện không hợp lệ' })
  @IsOptional()
  logoUrl?: string;

  @ApiPropertyOptional({ example: '0987654321' })
  @IsString({ message: 'Số điện thoại phải là chuỗi ký tự' })
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({ example: 'hotro@shop.com' })
  @IsString({ message: 'Email cửa hàng phải là chuỗi ký tự' })
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({ example: 'https://shop.com' })
  @IsString({ message: 'Website cửa hàng phải là chuỗi ký tự' })
  @IsOptional()
  website?: string;

  @ApiPropertyOptional({ example: 'Hà Nội' })
  @IsString({ message: 'Địa chỉ cửa hàng phải là chuỗi ký tự' })
  @IsOptional()
  address?: string;

  // Các mã hành chính chuẩn GHN cho kho gửi hàng của cửa hàng (không bắt buộc)
  @ApiPropertyOptional({ example: 201, description: 'Mã Tỉnh/TP kho gửi GHN' })
  @Type(() => Number)
  @IsNumber({}, { message: 'Mã Tỉnh/TP cửa hàng không hợp lệ' })
  @IsOptional()
  provinceId?: number;

  @ApiPropertyOptional({ example: 1484, description: 'Mã Quận/Huyện kho gửi GHN' })
  @Type(() => Number)
  @IsNumber({}, { message: 'Mã Quận/Huyện cửa hàng không hợp lệ' })
  @IsOptional()
  districtId?: number;

  @ApiPropertyOptional({ example: '1A0105', description: 'Mã Phường/Xã kho gửi GHN' })
  @IsString({ message: 'Mã Phường/Xã cửa hàng không hợp lệ' })
  @IsOptional()
  wardCode?: string;

  @ApiPropertyOptional({ example: 'Số 12, đường Xuân Thủy' })
  @IsString({ message: 'Địa chỉ chi tiết kho gửi không hợp lệ' })
  @IsOptional()
  streetDetail?: string;
}
