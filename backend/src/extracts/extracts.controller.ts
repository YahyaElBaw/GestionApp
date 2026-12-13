import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AUTH_COOKIE_NAME } from '../common/cookie.util';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateExtractDto, QueryExtractsDto, UpdateExtractDto } from './dto/extract.dto';
import { ExtractsService } from './extracts.service';

@ApiTags('extracts')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('extracts')
export class ExtractsController {
  constructor(private readonly extractsService: ExtractsService) {}

  @Get()
  @ApiOperation({ summary: 'List extracts with filters, pagination, and aggregated sumAmount' })
  @ApiOkResponse({ description: 'Paginated extracts with sumAmount' })
  findAll(@Query() query: QueryExtractsDto) {
    return this.extractsService.findAll(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new cash extract (sortie)' })
  @ApiCreatedResponse({ description: 'Created extract' })
  async create(@Body() dto: CreateExtractDto, @CurrentUser() currentUser: AuthenticatedUser) {
    const extract = await this.extractsService.create(dto, currentUser.userId);
    return { extract };
  }

  @Patch(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Update an existing extract' })
  @ApiOkResponse({ description: 'Updated extract' })
  async update(@Param('id') id: string, @Body() dto: UpdateExtractDto) {
    const extract = await this.extractsService.update(id, dto);
    return { extract };
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Soft-delete an extract (Rule R5)' })
  @ApiOkResponse({ description: 'Soft-deleted extract' })
  remove(@Param('id') id: string) {
    return this.extractsService.softDelete(id);
  }
}
