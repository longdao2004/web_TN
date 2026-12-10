import { IsOptional, 
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsString,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateProductBatchDto {
  @ApiProperty({ example: 'product-uuid' })
  @IsString({ message: 'Mã sản phẩm không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng chọn sản phẩm' })
  productId!: string;

  @ApiProperty({ example: '2023-10-01T00:00:00Z' })
  @IsDateString({}, { message: 'Ngày thu hoạch không đúng định dạng ngày tháng' })
  @IsNotEmpty({ message: 'Vui lòng chọn ngày thu hoạch' })
  harvestDate!: string;

  @ApiProperty({ example: '2024-10-01T00:00:00Z' })
  @IsDateString({}, { message: 'Hạn sử dụng không đúng định dạng ngày tháng' })
  @IsNotEmpty({ message: 'Vui lòng chọn hạn sử dụng' })
  expiryDate!: string;

  @ApiProperty({ example: 100 })
  @IsInt({ message: 'Số lượng tồn kho phải là số nguyên' })
  @Min(1, { message: 'Số lượng tối thiểu là 1' })
  @IsNotEmpty({ message: 'Vui lòng nhập số lượng tồn kho' })
  quantity!: number;

  @ApiProperty({ example: 50000 })
  @IsNumber({}, { message: 'Giá bán phải là một số hợp lệ' })
  @Min(0, { message: 'Giá không được âm' })
  @IsNotEmpty({ message: 'Vui lòng nhập giá bán' })
  price!: number;

  @ApiPropertyOptional({ example: 60000 })
  @IsOptional()
  @IsNumber({}, { message: 'Giá gốc phải là một số hợp lệ' })
  originalPrice?: number;
}
