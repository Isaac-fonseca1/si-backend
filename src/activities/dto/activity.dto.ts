import {
  IsString,
  IsOptional,
  IsEnum,
  IsBoolean,
  IsDateString,
  IsIn,
  MaxLength,
} from 'class-validator';
import { ActivityType } from '@prisma/client';

export class CreateActivityDto {
  @IsString()
  leadId: string;

  @IsOptional()
  @IsEnum(ActivityType)
  type?: ActivityType;

  @IsString()
  @MaxLength(160)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;
}

export class UpdateActivityDto {
  @IsOptional()
  @IsEnum(ActivityType)
  type?: ActivityType;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @IsBoolean()
  done?: boolean;
}

/** Filtros da agenda. */
export class ListActivityDto {
  @IsOptional()
  @IsString()
  leadId?: string;

  @IsOptional()
  @IsIn(['today', 'overdue', 'upcoming', 'done', 'open'])
  scope?: 'today' | 'overdue' | 'upcoming' | 'done' | 'open';
}
