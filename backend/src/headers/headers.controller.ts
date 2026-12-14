import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AUTH_COOKIE_NAME } from '../common/cookie.util';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateHeaderDto, UpdateHeaderDto } from './dto/header.dto';
import { HeadersService } from './headers.service';

@ApiTags('headers')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('headers')
export class HeadersController {
  constructor(private readonly headersService: HeadersService) {}

  @Get()
  @ApiOperation({ summary: 'List custom PDF headers (accessible to all authenticated users)' })
  @ApiOkResponse({ description: 'List of custom PDF headers' })
  findAll() {
    return this.headersService.findAll();
  }

  @Post()
  @Roles('admin')
  @ApiOperation({ summary: 'Create a custom PDF header (admin only)' })
  @ApiCreatedResponse({ description: 'Created PDF header' })
  async create(@Body() dto: CreateHeaderDto) {
    const header = await this.headersService.create(dto);
    return { header };
  }

  @Patch(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Update a custom PDF header (admin only)' })
  @ApiOkResponse({ description: 'Updated PDF header' })
  async update(@Param('id') id: string, @Body() dto: UpdateHeaderDto) {
    const header = await this.headersService.update(id, dto);
    return { header };
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete a custom PDF header (admin only)' })
  @ApiOkResponse({ description: 'Deleted PDF header' })
  remove(@Param('id') id: string) {
    return this.headersService.remove(id);
  }
}
