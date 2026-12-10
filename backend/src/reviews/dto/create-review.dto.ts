import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateReviewDto {
  @ApiProperty({ example: 'product-uuid' })
  @IsString({ message: 'Mã sản phẩm không hợp lệ' })
  @IsNotEmpty({ message: 'Thiếu mã sản phẩm cần đánh giá' })
  productId!: string;

  @ApiProperty({ example: 5, description: 'Điểm đánh giá từ 1 đến 5' })
  @IsInt({ message: 'Số sao đánh giá phải là số nguyên' })
  @Min(1, { message: 'Đánh giá tối thiểu là 1 sao' })
  @Max(5, { message: 'Đánh giá tối đa là 5 sao' })
  @IsNotEmpty({ message: 'Vui lòng chọn số sao đánh giá' })
  rating!: number;

  @ApiPropertyOptional({ example: 'Sản phẩm rất ngon và tươi!' })
  @IsString({ message: 'Nội dung đánh giá phải là chuỗi ký tự' })
  @IsOptional()
  comment?: string;
}
