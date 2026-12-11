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
import { ArchiveGroupDto, CreateGroupDto, UpdateGroupDto } from './dto/group.dto';
import { GroupsService } from './groups.service';

@ApiTags('groups')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Get()
  @ApiOperation({ summary: 'List groups (active only unless includeArchived=true)' })
  @ApiQuery({ name: 'includeArchived', required: false, type: Boolean })
  @ApiOkResponse({ description: 'Groups list' })
  findAll(@Query('includeArchived') includeArchived?: string) {
    return this.groupsService.findAll(includeArchived === 'true');
  }

  @Post()
  @ApiOperation({ summary: 'Create a group' })
  @ApiCreatedResponse({ description: 'Created group' })
  async create(@Body() dto: CreateGroupDto) {
    const group = await this.groupsService.create(dto);
    return { group };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a group' })
  @ApiOkResponse({ description: 'Updated group' })
  async update(@Param('id') id: string, @Body() dto: UpdateGroupDto) {
    const group = await this.groupsService.update(id, dto);
    return { group };
  }

  @Patch(':id/archive')
  @ApiOperation({ summary: 'Archive or unarchive a group' })
  @ApiOkResponse({ description: 'Updated group archive status' })
  async archive(@Param('id') id: string, @Body() dto: ArchiveGroupDto) {
    const group = await this.groupsService.setArchived(id, dto.isArchived);
    return { group };
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an unused group (409 if used by extracts, Rule R6)' })
  @ApiOkResponse({ description: 'Deleted group' })
  remove(@Param('id') id: string) {
    return this.groupsService.remove(id);
  }
}
