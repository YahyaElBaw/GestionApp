import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { AUTH_COOKIE_NAME } from '../common/cookie.util';
import { Roles } from '../common/decorators/roles.decorator';
import { CategoriesService } from './categories.service';
import { ArchiveCategoryDto, CreateCategoryDto, UpdateCategoryDto } from './dto/category.dto';

@ApiTags('categories')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'List categories (active only unless includeArchived=true)' })
  @ApiQuery({ name: 'includeArchived', required: false, type: Boolean })
  @ApiOkResponse({ description: 'Categories list' })
  findAll(@Query('includeArchived') includeArchived?: string) {
    return this.categoriesService.findAll(includeArchived === 'true');
  }

  @Post()
  @ApiOperation({ summary: 'Create a category' })
  @ApiCreatedResponse({ description: 'Created category' })
  async create(@Body() dto: CreateCategoryDto) {
    const category = await this.categoriesService.create(dto);
    return { category };
  }

  @Patch(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Update a category' })
  @ApiOkResponse({ description: 'Updated category' })
  async update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    const category = await this.categoriesService.update(id, dto);
    return { category };
  }

  @Patch(':id/archive')
  @Roles('admin')
  @ApiOperation({ summary: 'Archive or unarchive a category' })
  @ApiOkResponse({ description: 'Updated category archive status' })
  async archive(@Param('id') id: string, @Body() dto: ArchiveCategoryDto) {
    const category = await this.categoriesService.setArchived(id, dto.isArchived);
    return { category };
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete an unused category (409 if used by extracts, Rule R6)' })
  @ApiOkResponse({ description: 'Deleted category' })
  remove(@Param('id') id: string) {
    return this.categoriesService.remove(id);
  }
}
