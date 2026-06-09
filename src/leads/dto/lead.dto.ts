import {
  IsString,
  IsOptional,
  IsEmail,
  IsEnum,
  IsNumber,
  IsInt,
  IsArray,
  IsDateString,
  MaxLength,
  Min,
  ArrayMaxSize,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { LeadSource, Priority } from '@prisma/client';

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
  @IsString()
  @MaxLength(120)
  company?: string;

  /** Etapa de destino. Se omitido, usa a 1ª etapa do pipeline padrão. */
  @IsOptional()
  @IsString()
  stageId?: string;

  @IsOptional()
  @IsEnum(LeadSource)
  source?: LeadSource;

  @IsOptional()
  @IsEnum(Priority)
  priority?: Priority;

  @IsOptional()
  @IsNumber()
  @Min(0)
  budget?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(12)
  tags?: string[];

  @IsOptional()
  @IsDateString()
  expectedCloseDate?: string;

  @IsOptional()
  @IsString()
  propertyId?: string;
}

export class UpdateLeadDto extends CreateLeadDto {
  @IsOptional()
  @IsString()
  declare name: string;
}

/** Uma linha do CSV importado. */
export class ImportLeadRowDto {
  @IsString()
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsString()
  company?: string;

  @IsOptional()
  @IsNumber()
  budget?: number;

  @IsOptional()
  @IsString()
  source?: string;
}

export class ImportLeadsDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ImportLeadRowDto)
  rows: ImportLeadRowDto[];
}

/** Move um lead entre etapas do Kanban e o reordena. */
export class MoveLeadDto {
  @IsString()
  stageId: string;

  @IsInt()
  @Min(0)
  @Type(() => Number)
  position: number;
}
