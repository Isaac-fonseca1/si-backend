import {
  IsString,
  IsOptional,
  IsEnum,
  IsBoolean,
  IsInt,
  Min,
  Max,
  MaxLength,
} from 'class-validator';
import { AutomationTrigger, AutomationAction } from '@prisma/client';

export class CreateAutomationDto {
  @IsString()
  @MaxLength(80)
  name: string;

  @IsEnum(AutomationTrigger)
  trigger: AutomationTrigger;

  @IsOptional()
  @IsString()
  stageId?: string;

  @IsEnum(AutomationAction)
  action: AutomationAction;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  taskTitle?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  taskDueInDays?: number;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  notifyMessage?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class UpdateAutomationDto extends CreateAutomationDto {
  @IsOptional()
  declare name: string;

  @IsOptional()
  declare trigger: AutomationTrigger;

  @IsOptional()
  declare action: AutomationAction;
}
