import {
  IsString,
  IsOptional,
  IsEmail,
  IsEnum,
  IsNumber,
  IsInt,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { LeadStatus, LeadSource } from '@prisma/client';

export class CreateLeadDto {
  @IsString()
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsEnum(LeadStatus)
  status?: LeadStatus;

  @IsOptional()
  @IsEnum(LeadSource)
  source?: LeadSource;

  @IsOptional()
  @IsNumber()
  @Min(0)
  budget?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsString()
  propertyId?: string;
}

export class UpdateLeadDto extends CreateLeadDto {
  @IsOptional()
  @IsString()
  declare name: string;
}

/** Move um lead entre colunas do Kanban e o reordena. */
export class MoveLeadDto {
  @IsEnum(LeadStatus)
  status: LeadStatus;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  position: number;
}
