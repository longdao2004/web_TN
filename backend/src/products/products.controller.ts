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
  Query,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiConsumes, ApiBody } from '@nestjs/swagger'; // <-- Thêm thư viện của Swagger
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ModerateProductDto } from './dto/moderate-product.dto';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { checkRole } from '../auth/auth.helper';
import { Role } from '../auth/role.enum';

@ApiBearerAuth() // Hiện ổ khóa bảo mật cho tất cả các API trong file này
@Controller('products')
export class ProductsController {
  constructor(
    private readonly productsService: ProductsService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  @UseGuards(AuthGuard('jwt'))
  @Post()
  @UseInterceptors(FileInterceptor('image'))
  @ApiConsumes('multipart/form-data') // 1. Báo cho Swagger biết đây là dạng gửi File (Form Data)
  @ApiBody({
    // 2. Vẽ giao diện Form cho Swagger
    schema: {
      type: 'object',
      properties: {
        // Nút chọn file ảnh
        image: {
          type: 'string',
          format: 'binary',
          description: 'Bấm để chọn file ảnh từ máy tính của em',
        },
        // Các trường dữ liệu đi kèm
        name: { type: 'string', example: 'Cà chua hữu cơ Mộc Châu' },
        description: {
          type: 'string',
          example: 'Cà chua hái tại vườn, tươi ngon',
        },
        origin: { type: 'string', example: 'Mộc Châu, Sơn La' },
        unit: { type: 'string', example: 'kg' },
        price: { type: 'number', example: 35000 },
        originalPrice: { type: 'number', example: 45000 },
        quantity: { type: 'number', example: 50 },
        categoryId: {
          type: 'string',
          description: 'Dán ID của Category vào đây',
        },
        storeId: { type: 'string', description: 'Dán ID của Store vào đây' },
        harvestDate: { type: 'string', example: '2026-06-25T00:00:00Z' },
        expiryDate: { type: 'string', example: '2026-06-30T00:00:00Z' },
      },
    },
  })
  async create(
    @Req() req: any,
    @Body() createProductDto: CreateProductDto,
    @UploadedFile() file: any,
  ) {
    checkRole(req, [Role.SELLER, Role.ADMIN]);
    if (file) {
      // Bơm ảnh lên Cloudinary và lấy link gắn vào DTO
      const uploadResult = await this.cloudinaryService.uploadImage(file);
      createProductDto.imageUrl = uploadResult.secure_url;
    }
    return this.productsService.create(createProductDto, req.user.userId, req.user.role);
  }

  @Get()
  findAll(
    @Query('search') search?: string,
    @Query('categoryId') categoryId?: string,
    @Query('storeId') storeId?: string,
    @Query('minPrice') minPrice?: string,
    @Query('maxPrice') maxPrice?: string,
    @Query('sortBy') sortBy?: string,
    @Query('order') order?: 'asc' | 'desc',
    @Query('includeUnapproved') includeUnapproved?: string,
  ) {
    return this.productsService.findAll({
      search,
      categoryId,
      storeId,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      sortBy,
      order,
      includeUnapproved: includeUnapproved === 'true',
    });
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.productsService.findOne(id);
  }

  // API kiểm duyệt sản phẩm dành riêng cho Quản trị viên (Duyệt / Từ chối kèm lý do)
  @UseGuards(AuthGuard('jwt'))
  @Patch(':id/moderate')
  moderate(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ModerateProductDto,
  ) {
    checkRole(req, [Role.ADMIN]);
    return this.productsService.moderate(
      id,
      dto.action,
      dto.reason,
      dto.approveCertificates,
    );
  }

  @UseGuards(AuthGuard('jwt'))
  @Patch(':id')
  @UseInterceptors(FileInterceptor('images'))
  update(
    @Req() req: any,
    @Param('id') id: string,
    @Body() updateProductDto: UpdateProductDto,
    @UploadedFile() file?: any,
  ) {
    checkRole(req, [Role.SELLER, Role.ADMIN]);
    return this.productsService.update(id, updateProductDto, req.user.userId, req.user.role, file);
  }

  @UseGuards(AuthGuard('jwt'))
  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    checkRole(req, [Role.SELLER, Role.ADMIN]);
    return this.productsService.remove(id, req.user.userId, req.user.role);
  }
}
