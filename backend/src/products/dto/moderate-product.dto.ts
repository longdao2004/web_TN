import { IsBoolean, IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// DTO kiểm duyệt sản phẩm dành cho Quản trị viên
export class ModerateProductDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'], example: 'APPROVE' })
  @IsIn(['APPROVE', 'REJECT'], {
    message: 'Hành động kiểm duyệt phải là APPROVE hoặc REJECT',
  })
  action!: 'APPROVE' | 'REJECT';

  @ApiPropertyOptional({
    example: 'Thiếu thông tin xuất xứ và mô tả chi tiết sản phẩm',
  })
  @IsOptional()
  @IsString({ message: 'Lý do từ chối phải là chuỗi ký tự' })
  reason?: string;

  // Tùy chọn duyệt gộp luôn các chứng nhận đang chờ của sản phẩm khi Admin bấm Phê duyệt sản phẩm
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  approveCertificates?: boolean;
}
