import {
  IsString,
  IsOptional,
  IsEnum,
  IsBoolean,
  IsArray,
  MaxLength,
  Matches,
} from 'class-validator';
import { StageCategory } from '@prisma/client';

export class CreatePipelineDto {
  @IsString()
  @MaxLength(80)
  name: string;
}

export class UpdatePipelineDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

const HEX = /^#([0-9a-fA-F]{6})$/;

export class CreateStageDto {
  @IsString()
  @MaxLength(60)
  name: string;

  @IsOptional()
  @Matches(HEX, { message: 'color deve ser hexadecimal (#RRGGBB)' })
  color?: string;

  @IsOptional()
  @IsEnum(StageCategory)
  category?: StageCategory;
}

export class UpdateStageDto {
  @IsOptional()
  @IsString()
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @Matches(HEX, { message: 'color deve ser hexadecimal (#RRGGBB)' })
  color?: string;

  @IsOptional()
  @IsEnum(StageCategory)
  category?: StageCategory;
}

/** Reordenação das etapas: lista de ids na nova ordem. */
export class ReorderStagesDto {
  @IsArray()
  @IsString({ each: true })
  stageIds: string[];
}
