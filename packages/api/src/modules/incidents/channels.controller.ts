/** Public web reporting, authenticated telecom channels, and privacy-safe tracking. */
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { timingSafeEqual } from 'crypto';
import { Public } from '../../common/decorators/public.decorator';
import { Channel, IncidentCategory, Priority } from '@cewers/shared';
import { IncidentsService } from './incidents.service';
import { IsEnum, IsIn, IsOptional, IsString, IsLatitude, IsLongitude, MaxLength, MinLength } from 'class-validator';

class PublicIncidentDto {
  @IsEnum(IncidentCategory) category!: IncidentCategory;
  @IsString() @MinLength(3) @MaxLength(2000) description!: string;
  @IsOptional() @IsLongitude() lng?: number;
  @IsOptional() @IsLatitude() lat?: number;
  @IsOptional() @IsString() lgaId?: string;
  @IsOptional() @IsString() wardId?: string;
  @IsOptional() @IsString() @MaxLength(32) reporterPhone?: string;
}

class ChannelIncidentDto {
  @IsEnum(IncidentCategory) category!: IncidentCategory;
  @IsString() @MinLength(3) @MaxLength(2000) description!: string;
  @IsOptional() @IsLongitude() lng?: number;
  @IsOptional() @IsLatitude() lat?: number;
  @IsOptional() @IsString() lgaId?: string;
  @IsOptional() @IsString() wardId?: string;
  @IsIn([Channel.USSD, Channel.SMS, Channel.VOICE, Channel.PANIC]) channel!: Channel;
  @IsOptional() @IsString() @MaxLength(32) reporterPhone?: string;
  @IsOptional() @IsEnum(Priority) priorityHint?: Priority;
}

@ApiTags('channels')
@Controller('channels')
export class ChannelsController {
  constructor(
    private readonly incidents: IncidentsService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('public/incident')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit an untrusted public web report for operator triage' })
  submitPublic(@Body() dto: PublicIncidentDto) {
    return this.incidents.report({
      category: dto.category,
      description: dto.description,
      geo: dto.lng != null && dto.lat != null ? { lng: dto.lng, lat: dto.lat } : undefined,
      lgaId: dto.lgaId,
      wardId: dto.wardId,
      channel: Channel.APP,
      anonymous: true,
      reporterPhone: dto.reporterPhone,
    });
  }

  @Post('incident')
  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit an authenticated USSD/SMS/Voice/Panic report' })
  async submitTrusted(@Body() dto: ChannelIncidentDto, @Headers('x-channel-key') apiKey?: string) {
    this.assertChannelKey(apiKey);
    return this.incidents.report({
      category: dto.category,
      description: dto.description,
      geo: dto.lng != null && dto.lat != null ? { lng: dto.lng, lat: dto.lat } : undefined,
      lgaId: dto.lgaId,
      wardId: dto.wardId,
      channel: dto.channel,
      anonymous: true,
      reporterPhone: dto.reporterPhone,
      priorityHint: dto.priorityHint,
    });
  }

  @Get('incidents/:reference/status')
  @Public()
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({ summary: 'Track a report by reference without exposing its description or location' })
  track(@Param('reference') reference: string) {
    return this.incidents.trackByReference(reference);
  }

  private assertChannelKey(apiKey?: string) {
    const expected = this.config.get<string>('CHANNEL_API_KEY');
    if (!expected) throw new ServiceUnavailableException('Trusted incident channel is not configured');
    const received = Buffer.from(apiKey || '');
    const expectedBuffer = Buffer.from(expected);
    if (received.length !== expectedBuffer.length || !timingSafeEqual(received, expectedBuffer)) {
      throw new UnauthorizedException('Invalid channel API key');
    }
  }
}
