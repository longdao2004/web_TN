import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ShippingService } from './shipping.service';
import { CalculateFeeDto } from './dto/calculate-fee.dto';

@ApiTags('shipping')
@Controller('shipping')
export class ShippingController {
  constructor(private readonly shippingService: ShippingService) {}

  @Get('provinces')
  @ApiOperation({ summary: 'Lấy danh sách Tỉnh/Thành phố từ GHN Sandbox' })
  getProvinces() {
    return this.shippingService.getProvinces();
  }

  @Get('districts')
  @ApiOperation({ summary: 'Lấy danh sách Quận/Huyện theo Tỉnh từ GHN Sandbox' })
  getDistricts(@Query('provinceId') provinceId: string) {
    return this.shippingService.getDistricts(Number(provinceId));
  }

  @Get('wards')
  @ApiOperation({ summary: 'Lấy danh sách Phường/Xã theo Quận/Huyện từ GHN Sandbox' })
  getWards(@Query('districtId') districtId: string) {
    return this.shippingService.getWards(Number(districtId));
  }

  @Post('calculate-fee')
  @ApiOperation({ summary: 'Tính phí vận chuyển & ngày giao dự kiến qua GHN Sandbox' })
  calculateFee(@Body() dto: CalculateFeeDto) {
    return this.shippingService.calculateFee(dto);
  }
}