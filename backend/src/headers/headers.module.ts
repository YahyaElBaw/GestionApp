import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { HeadersController } from './headers.controller';
import { HeadersService } from './headers.service';
import { PdfHeader, PdfHeaderSchema } from './schemas/pdf-header.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: PdfHeader.name, schema: PdfHeaderSchema }])],
  controllers: [HeadersController],
  providers: [HeadersService],
  exports: [HeadersService],
})
export class HeadersModule {}
