import { IsString, IsOptional, IsNotEmpty } from 'class-validator';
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
}
