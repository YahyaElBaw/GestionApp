import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import { AUTH_COOKIE_NAME } from '../common/cookie.util';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { UpdateSettingsDto } from './dto/settings.dto';
import { SettingsService, UploadedLogoFile } from './settings.service';

@ApiTags('settings')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Get application and company settings' })
  @ApiOkResponse({ description: 'Settings document' })
  async getSettings() {
    const settings = await this.settingsService.getSettings();
    return { settings };
  }

  @Patch()
  @Roles('admin')
  @ApiOperation({ summary: 'Update company name, address, phone, or currency' })
  @ApiOkResponse({ description: 'Updated settings' })
  async updateSettings(@Body() dto: UpdateSettingsDto) {
    const settings = await this.settingsService.updateSettings(dto);
    return { settings };
  }

  @Post('logo')
  @Roles('admin')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 1024 * 1024 + 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: 'Upload company logo (PNG or JPG, max 1 MB)' })
  @ApiOkResponse({ description: 'Updated settings with logoUrl' })
  async uploadLogo(@UploadedFile() file?: UploadedLogoFile) {
    const settings = await this.settingsService.saveLogo(file);
    return { settings };
  }

  @Public()
  @Get('logo-file')
  @ApiOperation({ summary: 'Serve uploaded company logo image' })
  async getLogoFile(@Res() res: Response) {
    const logo = await this.settingsService.getLogoBuffer();
    if (!logo) {
      throw new NotFoundException('Aucun logo enregistré');
    }
    res.setHeader('Content-Type', logo.mimeType);
    res.setHeader('Cache-Control', 'no-cache');
    res.send(logo.buffer);
  }
}
