import { Controller, Get } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Connection } from 'mongoose';
import { Public } from './common/decorators/public.decorator';

const READY_STATE_LABELS: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Check API and MongoDB replica set connection status' })
  @ApiOkResponse({
    description: 'Service health status',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', example: 'ok' },
        service: { type: 'string', example: 'gestion-backend' },
        database: { type: 'string', example: 'connected' },
        timestamp: { type: 'string', example: '2026-12-10T22:00:00.000Z' },
      },
    },
  })
  check() {
    const dbState = READY_STATE_LABELS[this.connection.readyState] ?? 'unknown';
    return {
      status: 'ok',
      service: 'gestion-backend',
      database: dbState,
      timestamp: new Date().toISOString(),
    };
  }
}
