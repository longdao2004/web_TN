import { IsDateString, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateCertificateDto {
  @ApiProperty({ example: 'product-uuid' })
  @IsString({ message: 'Mã sản phẩm không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng chọn sản phẩm' })
  productId!: string;

  @ApiProperty({ example: 'VietGAP' })
  @IsString({ message: 'Tên chứng nhận không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng nhập tên chứng nhận' })
  name!: string;

  @ApiPropertyOptional({ example: 'Chi cục Trồng trọt & BVTV' })
  @IsOptional()
  @IsString({ message: 'Cơ quan cấp phải là chuỗi ký tự' })
  issuer?: string;

  @ApiPropertyOptional({ example: 'https://example.com/certificate.jpg' })
  @IsOptional()
  @IsString({ message: 'Đường dẫn ảnh chứng nhận không hợp lệ' })
  imageUrl?: string;

  @ApiProperty({ example: '2023-10-01T00:00:00Z' })
  @IsDateString({}, { message: 'Ngày cấp không đúng định dạng ngày tháng' })
  @IsNotEmpty({ message: 'Vui lòng chọn ngày cấp chứng nhận' })
  issueDate!: string;

  @ApiPropertyOptional({ example: '2024-10-01T00:00:00Z' })
  @IsOptional()
  @IsDateString({}, { message: 'Ngày hết hạn không đúng định dạng ngày tháng' })
  expiryDate?: string;
}
