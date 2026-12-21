import { IsDateString, IsIn, IsInt, IsObject, IsOptional, IsString, MaxLength, Min, ValidateNested, IsLongitude, IsLatitude } from 'class-validator';
import { Type } from 'class-transformer';

class GeoDto {
  @IsLongitude() lng!: number;
  @IsLatitude() lat!: number;
}

export class RegisterSensorDto {
  @IsString() @MaxLength(80) externalId!: string;
  @IsString() @MaxLength(160) name!: string;
  @IsIn(['DRONE', 'CAMERA', 'TRESPASS', 'GUNSHOT', 'METAL']) type!: string;
  @IsString() lgaId!: string;
  @IsOptional() @IsString() wardId?: string;
  @IsOptional() @IsString() manufacturer?: string;
  @IsOptional() @IsString() firmware?: string;
  @IsOptional() @IsString() streamUrl?: string;
  @IsOptional() @IsObject() metadata?: Record<string, unknown>;
  @IsOptional() @ValidateNested() @Type(() => GeoDto) geo?: GeoDto;
}

export class SensorEventDto {
  @IsString() @MaxLength(80) eventType!: string;
  @IsOptional() @IsIn(['INFO', 'WARNING', 'CRITICAL']) severity?: string;
  @IsString() @MaxLength(500) summary!: string;
  @IsOptional() @IsObject() reading?: Record<string, unknown>;
  @IsOptional() @IsDateString() observedAt?: string;
  @IsOptional() @IsString() @MaxLength(120) externalId?: string;
  @IsOptional() @IsIn(['ONLINE', 'DEGRADED', 'OFFLINE', 'MAINTENANCE']) status?: string;
}

export class SensorHeartbeatDto {
  @IsOptional() @IsIn(['ONLINE', 'DEGRADED', 'OFFLINE', 'MAINTENANCE']) status?: string;
  @IsOptional() @IsObject() metadata?: Record<string, unknown>;
}
