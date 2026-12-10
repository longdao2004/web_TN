import { PartialType, OmitType } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';
import { CreateProductBatchDto } from './create-product-batch.dto';

export class UpdateProductBatchDto extends PartialType(
  OmitType(CreateProductBatchDto, ['productId', 'quantity'] as const),
) {
  @IsOptional()
  @IsInt({ message: 'Số lượng tồn kho phải là số nguyên' })
  @Min(0, { message: 'Số lượng tồn kho không được âm' })
  quantity?: number;
}
