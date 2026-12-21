import { IsEnum, IsLatitude, IsLongitude, IsInt, IsObject, IsOptional, IsString, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { MediaType } from '@cewers/shared';

class GeoPointDto {
  @IsLongitude()
  lng!: number;

  @IsLatitude()
  lat!: number;
}

export class CreateMediaAssetDto {
  @IsEnum(MediaType)
  type!: MediaType;

  @IsString()
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(25 * 1024 * 1024)
  @Type(() => Number)
  sizeBytes!: number;

  @IsOptional()
  @IsObject()
  @Type(() => GeoPointDto)
  geo?: GeoPointDto;
}
