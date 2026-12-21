import { IsBoolean, IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Agency, Role } from '@cewers/shared';

export class CreateUserDto {
  @IsString()
  @MinLength(3)
  @MaxLength(32)
  @Matches(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/)
  username!: string;
  @IsString() @MinLength(7) phone!: string;
  @IsString() @MinLength(2) name!: string;
  @IsEnum(Role) role!: Role;
  @IsOptional() @IsEnum(Agency) agency?: Agency;
  @IsOptional() @IsString() lgaId?: string;
}

export class SetUserActiveDto {
  @IsBoolean() isActive!: boolean;
}
