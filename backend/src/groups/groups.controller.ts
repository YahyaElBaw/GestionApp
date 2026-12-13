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
import { ArchiveGroupDto, CloseGroupDto, CreateGroupDto, UpdateGroupDto } from './dto/group.dto';
import { GroupsService } from './groups.service';

@ApiTags('groups')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Get()
  @ApiOperation({
    summary: 'List sortie groups with aggregated spentAmount and remainingAmount (reste)',
  })
  @ApiQuery({ name: 'includeArchived', required: false, type: Boolean })
  @ApiOkResponse({ description: 'Groups list' })
  findAll(@Query('includeArchived') includeArchived?: string) {
    return this.groupsService.findAll(includeArchived === 'true');
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get group details and all sorties belonging to this group' })
  @ApiOkResponse({ description: 'Group details with extracts' })
  findDetail(@Param('id') id: string) {
    return this.groupsService.findDetail(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a sortie group' })
  @ApiCreatedResponse({ description: 'Created group' })
  async create(@Body() dto: CreateGroupDto) {
    const group = await this.groupsService.create(dto);
    return { group };
  }

  @Patch(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Update a sortie group' })
  @ApiOkResponse({ description: 'Updated group' })
  async update(@Param('id') id: string, @Body() dto: UpdateGroupDto) {
    const group = await this.groupsService.update(id, dto);
    return { group };
  }

  @Patch(':id/close')
  @Roles('admin')
  @ApiOperation({ summary: 'Close or reopen a sortie group' })
  @ApiOkResponse({ description: 'Updated group closed status' })
  async close(@Param('id') id: string, @Body() dto: CloseGroupDto) {
    const group = await this.groupsService.setClosed(id, dto.isClosed);
    return { group };
  }

  @Patch(':id/archive')
  @Roles('admin')
  @ApiOperation({ summary: 'Archive or unarchive a group' })
  @ApiOkResponse({ description: 'Updated group archive status' })
  async archive(@Param('id') id: string, @Body() dto: ArchiveGroupDto) {
    const group = await this.groupsService.setArchived(id, dto.isArchived);
    return { group };
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete an empty group (409 if it contains extracts, Rule R6)' })
  @ApiOkResponse({ description: 'Deleted group' })
  remove(@Param('id') id: string) {
    return this.groupsService.remove(id);
  }
}
