import { IsArray, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { PaymentProvider } from '@prisma/client';

export class CreatePaymentDto {
  // Mã đơn hàng chính (hoặc đơn hàng đầu tiên)
  @ApiProperty({ example: 'order-uuid' })
  @IsString({ message: 'Mã đơn hàng không hợp lệ' })
  @IsNotEmpty({ message: 'Thiếu mã đơn hàng cần thanh toán' })
  orderId!: string;

  // Danh sách tất cả mã đơn hàng con khi đặt hàng từ nhiều gian hàng
  @ApiProperty({ example: ['order-uuid-1', 'order-uuid-2'], required: false })
  @IsArray({ message: 'Danh sách mã đơn hàng không hợp lệ' })
  @IsOptional()
  orderIds?: string[];

  // Phương thức thanh toán (COD hoặc VNPAY)
  @ApiProperty({ enum: PaymentProvider, example: PaymentProvider.VNPAY })
  @IsEnum(PaymentProvider, { message: 'Phương thức thanh toán không hợp lệ' })
  @IsNotEmpty({ message: 'Vui lòng chọn phương thức thanh toán' })
  provider!: PaymentProvider;
}
