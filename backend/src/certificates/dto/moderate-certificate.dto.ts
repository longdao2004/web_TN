import { IsIn, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

// DTO kiểm duyệt chứng nhận chất lượng dành cho Quản trị viên
export class ModerateCertificateDto {
  @ApiProperty({ enum: ['APPROVE', 'REJECT'], example: 'APPROVE' })
  @IsIn(['APPROVE', 'REJECT'], {
    message: 'Hành động kiểm duyệt phải là APPROVE hoặc REJECT',
  })
  action!: 'APPROVE' | 'REJECT';

  @ApiPropertyOptional({
    example: 'Ảnh giấy chứng nhận bị mờ, không đọc được số hiệu và dấu mộc',
  })
  @IsOptional()
  @IsString({ message: 'Lý do từ chối phải là chuỗi ký tự' })
  reason?: string;
}
