import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Req,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CertificatesService } from './certificates.service';
import { CreateCertificateDto } from './dto/create-certificate.dto';
import { UpdateCertificateDto } from './dto/update-certificate.dto';
import { ModerateCertificateDto } from './dto/moderate-certificate.dto';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '../auth/role.enum';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';

@ApiTags('certificates')
@Controller('certificates')
export class CertificatesController {
  constructor(private readonly certificatesService: CertificatesService) {}

  // Thêm chứng nhận mới (hỗ trợ cả JSON hoặc FormData có file ảnh `image`)
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SELLER, Role.ADMIN)
  @Post()
  @UseInterceptors(FileInterceptor('image'))
  @ApiOperation({ summary: 'Chủ cửa hàng thêm chứng nhận cho sản phẩm' })
  create(
    @Req() req: any,
    @Body() createCertificateDto: CreateCertificateDto,
    @UploadedFile() file?: any,
  ) {
    return this.certificatesService.create(
      req.user.userId,
      req.user.role,
      createCertificateDto,
      file,
    );
  }

  // Admin lấy danh sách toàn bộ chứng nhận để kiểm duyệt
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ADMIN)
  @Get('admin')
  @ApiOperation({ summary: 'Admin lấy danh sách chứng nhận cần kiểm duyệt' })
  findAllForAdmin() {
    return this.certificatesService.findAllForAdmin();
  }

  // API Public: Chỉ trả về các chứng nhận đã được Admin phê duyệt
  @Get('product/:productId')
  @ApiOperation({ summary: 'Lấy danh sách các chứng nhận đã duyệt của một sản phẩm' })
  findByProduct(@Param('productId') productId: string) {
    return this.certificatesService.findByProduct(productId);
  }

  // Admin phê duyệt hoặc từ chối chứng nhận
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.ADMIN)
  @Patch(':id/moderate')
  @ApiOperation({ summary: 'Admin kiểm duyệt chứng nhận chất lượng' })
  moderate(@Param('id') id: string, @Body() dto: ModerateCertificateDto) {
    return this.certificatesService.moderate(id, dto.action, dto.reason);
  }

  // Chủ cửa hàng cập nhật chứng nhận (hỗ trợ upload ảnh mới, tự động đưa về Chờ duyệt lại)
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SELLER, Role.ADMIN)
  @Patch(':id')
  @UseInterceptors(FileInterceptor('image'))
  @ApiOperation({ summary: 'Chủ cửa hàng cập nhật chứng nhận' })
  update(
    @Req() req: any,
    @Param('id') id: string,
    @Body() updateCertificateDto: UpdateCertificateDto,
    @UploadedFile() file?: any,
  ) {
    return this.certificatesService.update(
      req.user.userId,
      req.user.role,
      id,
      updateCertificateDto,
      file,
    );
  }

  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SELLER, Role.ADMIN)
  @Delete(':id')
  @ApiOperation({ summary: 'Xóa chứng nhận' })
  remove(@Req() req: any, @Param('id') id: string) {
    return this.certificatesService.remove(req.user.userId, req.user.role, id);
  }
}
