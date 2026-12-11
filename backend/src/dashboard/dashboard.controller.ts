import { Controller, Get } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AUTH_COOKIE_NAME } from '../common/cookie.util';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@ApiCookieAuth(AUTH_COOKIE_NAME)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('summary')
  @ApiOperation({
    summary: 'Get current balance, this month totals, and chart aggregations',
  })
  @ApiOkResponse({ description: 'Dashboard summary data' })
  getSummary() {
    return this.dashboardService.getSummary();
  }
}
