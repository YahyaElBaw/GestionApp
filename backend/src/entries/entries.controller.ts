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
import { CreateEntryDto, QueryEntriesDto, UpdateEntryDto } from './dto/entry.dto';
import { EntriesService } from './entries.service';

@ApiTags('entries')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('entries')
export class EntriesController {
  constructor(private readonly entriesService: EntriesService) {}

  @Get()
  @ApiOperation({ summary: 'List entries with filters, pagination, and aggregated sumAmount' })
  @ApiOkResponse({ description: 'Paginated entries with sumAmount' })
  findAll(@Query() query: QueryEntriesDto) {
    return this.entriesService.findAll(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new cash entry' })
  @ApiCreatedResponse({ description: 'Created entry' })
  async create(@Body() dto: CreateEntryDto, @CurrentUser() currentUser: AuthenticatedUser) {
    const entry = await this.entriesService.create(dto, currentUser.userId);
    return { entry };
  }

  @Patch(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Update an existing entry' })
  @ApiOkResponse({ description: 'Updated entry' })
  async update(@Param('id') id: string, @Body() dto: UpdateEntryDto) {
    const entry = await this.entriesService.update(id, dto);
    return { entry };
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Soft-delete an entry (Rule R5)' })
  @ApiOkResponse({ description: 'Soft-deleted entry' })
  remove(@Param('id') id: string) {
    return this.entriesService.softDelete(id);
  }
}
