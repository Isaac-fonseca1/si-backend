import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { PipelinesService } from './pipelines.service';
import {
  CreatePipelineDto,
  UpdatePipelineDto,
  CreateStageDto,
  UpdateStageDto,
  ReorderStagesDto,
} from './dto/pipeline.dto';

@UseGuards(JwtAuthGuard)
@ApiTags('Pipelines')
@ApiBearerAuth()
@Controller('pipelines')
export class PipelinesController {
  constructor(private readonly pipelines: PipelinesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.pipelines.list(user.id);
  }

  @Get(':id')
  getOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.pipelines.getOne(user.id, id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePipelineDto) {
    return this.pipelines.create(user.id, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdatePipelineDto,
  ) {
    return this.pipelines.update(user.id, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.pipelines.remove(user.id, id);
  }

  // ── Etapas ──────────────────────────────────────────────────────

  @Post(':id/stages')
  addStage(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreateStageDto,
  ) {
    return this.pipelines.addStage(user.id, id, dto);
  }

  @Patch(':id/stages/reorder')
  reorder(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReorderStagesDto,
  ) {
    return this.pipelines.reorderStages(user.id, id, dto);
  }

  @Patch('stages/:stageId')
  updateStage(
    @CurrentUser() user: AuthUser,
    @Param('stageId') stageId: string,
    @Body() dto: UpdateStageDto,
  ) {
    return this.pipelines.updateStage(user.id, stageId, dto);
  }

  @Delete('stages/:stageId')
  removeStage(
    @CurrentUser() user: AuthUser,
    @Param('stageId') stageId: string,
  ) {
    return this.pipelines.removeStage(user.id, stageId);
  }
}
