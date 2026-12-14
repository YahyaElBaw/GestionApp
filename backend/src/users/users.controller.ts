import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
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
import { CreateUserDto } from './dto/create-user.dto';
import { RevealPasswordDto } from './dto/reveal-password.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Roles('admin')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List all users (admin only)' })
  @ApiOkResponse({ description: 'List of users' })
  findAll() {
    return this.usersService.findAll();
  }

  @Post()
  @ApiOperation({ summary: 'Create a new user (admin only)' })
  @ApiCreatedResponse({ description: 'Created user' })
  async create(@Body() dto: CreateUserDto) {
    const user = await this.usersService.create(dto);
    return { user };
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a user (admin only)' })
  @ApiOkResponse({ description: 'Updated user' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    const user = await this.usersService.update(id, dto, currentUser.userId);
    return { user };
  }

  @Post('reveal-passwords')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reveal all available user passwords after verifying admin password (admin only)',
  })
  @ApiOkResponse({ description: 'Map of userId to decrypted password or null' })
  revealAllPasswords(
    @Body() dto: RevealPasswordDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.usersService.revealAllPasswords(dto.adminPassword, currentUser.userId);
  }

  @Post(':id/reveal-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Reveal user password after verifying admin password (admin only)',
  })
  @ApiOkResponse({ description: 'Decrypted user password' })
  revealPassword(
    @Param('id') id: string,
    @Body() dto: RevealPasswordDto,
    @CurrentUser() currentUser: AuthenticatedUser,
  ) {
    return this.usersService.revealPassword(id, dto.adminPassword, currentUser.userId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a user (admin only)' })
  @ApiOkResponse({ description: 'User deleted' })
  remove(@Param('id') id: string, @CurrentUser() currentUser: AuthenticatedUser) {
    return this.usersService.remove(id, currentUser.userId);
  }
}
