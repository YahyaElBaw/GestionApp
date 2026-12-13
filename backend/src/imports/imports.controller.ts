import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Res } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import { AUTH_COOKIE_NAME } from '../common/cookie.util';
import { AuthenticatedUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CommitImportDto, PreviewImportDto, RollbackImportDto } from './dto/import.dto';
import { ImportsService } from './imports.service';

@ApiTags('imports')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('imports')
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Post('preview')
  @ApiOperation({
    summary: 'Parse, validate, and preview a JSON import without writing entries or extracts',
  })
  @ApiCreatedResponse({ description: 'Preview import batch created' })
  async preview(@Body() dto: PreviewImportDto, @CurrentUser() currentUser: AuthenticatedUser) {
    const batch = await this.importsService.preview(dto, currentUser.userId);
    return { batch };
  }

  @Get()
  @Roles('admin')
  @ApiOperation({ summary: 'List committed and rolled-back import batches' })
  @ApiOkResponse({ description: 'Import batch history' })
  findAllHistory() {
    return this.importsService.findAllHistory();
  }

  @Get('sample')
  @ApiOperation({ summary: 'Download sample JSON import file' })
  @ApiOkResponse({ description: 'Sample JSON file' })
  getSample(@Res() res: Response) {
    const sample = this.importsService.getSampleImportJson();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sample-import.json"');
    res.send(JSON.stringify(sample, null, 2));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get import batch details with preview rows' })
  @ApiOkResponse({ description: 'Import batch details' })
  async findOne(@Param('id') id: string) {
    const batch = await this.importsService.findById(id);
    return { batch };
  }

  @Post(':id/commit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Commit preview import batch inside a MongoDB transaction (Rule R11)',
  })
  @ApiOkResponse({ description: 'Committed import batch result' })
  commit(
    @Param('id') id: string,
    @Body() dto: CommitImportDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.importsService.commit(id, dto, currentUser.userId);
  }

  @Post(':id/rollback')
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Roll back a committed import batch by soft-deleting its rows (Rule R12)',
  })
  @ApiOkResponse({ description: 'Rolled-back import batch result' })
  rollback(@Param('id') id: string, @Body() dto: RollbackImportDto) {
    return this.importsService.rollback(id, dto);
  }
}
