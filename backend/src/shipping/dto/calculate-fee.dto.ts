import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CalculateFeeDto {
  // Mã cửa hàng bán (nếu có, hệ thống sẽ tính cước từ địa chỉ kho của đúng cửa hàng đó)
  @IsOptional()
  @IsString({ message: 'Mã cửa hàng không hợp lệ' })
  storeId?: string;

  @Type(() => Number)
  @IsInt({ message: 'Mã quận/huyện nhận hàng không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng chọn quận/huyện nhận hàng' })
  toDistrictId!: number;

  @IsString({ message: 'Mã phường/xã nhận hàng không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng chọn phường/xã nhận hàng' })
  toWardCode!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Khối lượng phải là số nguyên (gram)' })
  @Min(100, { message: 'Khối lượng tối thiểu là 100g' })
  weight?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'Giá trị đơn hàng phải là số' })
  @Min(0)
  insuranceValue?: number;
}