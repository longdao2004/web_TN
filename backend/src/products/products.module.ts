import { Module } from '@nestjs/common';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { CloudinaryModule } from '../cloudinary/cloudinary.module';
import { MailModule } from '../mail/mail.module';

@Module({
  imports: [CloudinaryModule, MailModule],
  controllers: [ProductsController],
  providers: [ProductsService],
})
export class ProductsModule {}
