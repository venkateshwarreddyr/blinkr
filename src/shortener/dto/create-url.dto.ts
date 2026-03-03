import { IsUrl, IsOptional, IsString, IsDateString, MaxLength, Matches } from 'class-validator';

export class CreateUrlDto {
  @IsUrl({ require_protocol: true })
  @MaxLength(2048)
  originalUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(/^[0-9a-zA-Z]+$/, { message: 'Custom code must be alphanumeric (Base62)' })
  customCode?: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
}
