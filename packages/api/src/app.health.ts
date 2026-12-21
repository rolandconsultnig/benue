import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from './common/decorators/public.decorator';
import { PrismaService } from './prisma.service';

@ApiTags('health')
@Controller('health')
export class AppHealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('live')
  @Public()
  @ApiOperation({ summary: 'Process liveness probe' })
  liveness() {
    return { status: 'ok', service: 'cewers-api', timestamp: new Date().toISOString() };
  }

  @Get()
  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @ApiOperation({ summary: 'Database-backed readiness probe' })
  async readiness() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'ok',
        service: 'cewers-api',
        timestamp: new Date().toISOString(),
        info: { database: { status: 'up' } },
      };
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        service: 'cewers-api',
        info: { database: { status: 'down' } },
      });
    }
  }
}
