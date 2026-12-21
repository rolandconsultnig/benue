import { Body, Controller, Get, Headers, Param, Post, Query, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Capability } from '@cewers/shared';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CapabilitiesGuard } from '../../common/guards/capabilities.guard';
import { Capabilities } from '../../common/decorators/capabilities.decorator';
import { SensorsService } from './sensors.service';
import { RegisterSensorDto, SensorEventDto, SensorHeartbeatDto } from './sensors.dto';

@ApiTags('sensors')
@Controller('sensors')
export class SensorsController {
  constructor(private readonly sensors: SensorsService) {}

  @Get()
  @UseGuards(JwtAuthGuard, CapabilitiesGuard)
  @Capabilities(Capability.VIEW_COP_MAP)
  findAll(@Query('type') type?: string, @Query('lgaId') lgaId?: string) {
    return this.sensors.findAll(type, lgaId);
  }

  @Post()
  @UseGuards(JwtAuthGuard, CapabilitiesGuard)
  @Capabilities(Capability.MANAGE_USERS)
  register(@Body() dto: RegisterSensorDto) {
    return this.sensors.register(dto);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, CapabilitiesGuard)
  @Capabilities(Capability.VIEW_COP_MAP)
  findOne(@Param('id') id: string) {
    return this.sensors.findOne(id);
  }

  @Get(':id/events')
  @UseGuards(JwtAuthGuard, CapabilitiesGuard)
  @Capabilities(Capability.VIEW_COP_MAP)
  events(@Param('id') id: string, @Query('limit') limit?: string) {
    return this.sensors.events(id, limit ? Number(limit) : 100);
  }

  @Post(':externalId/heartbeat')
  @Public()
  heartbeat(
    @Param('externalId') externalId: string,
    @Body() dto: SensorHeartbeatDto,
    @Headers('x-sensor-key') key: string | undefined,
  ) {
    this.authorizeSensor(key);
    return this.sensors.heartbeat(externalId, dto);
  }

  @Post(':externalId/events')
  @Public()
  ingest(
    @Param('externalId') externalId: string,
    @Body() dto: SensorEventDto,
    @Headers('x-sensor-key') key: string | undefined,
  ) {
    this.authorizeSensor(key);
    return this.sensors.ingest(externalId, dto);
  }

  private authorizeSensor(key?: string) {
    const expected = process.env.SENSOR_API_KEY;
    if (expected && key !== expected) throw new UnauthorizedException('Invalid sensor API key');
  }
}
