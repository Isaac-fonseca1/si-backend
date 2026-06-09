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
import { LeadsService } from './leads.service';
import {
  CreateLeadDto,
  UpdateLeadDto,
  MoveLeadDto,
  ImportLeadsDto,
} from './dto/lead.dto';

@ApiTags('Leads')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('leads')
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLeadDto) {
    return this.leads.create(user.id, dto);
  }

  @Post('import')
  import(@CurrentUser() user: AuthUser, @Body() dto: ImportLeadsDto) {
    return this.leads.importLeads(user.id, dto.rows);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('pipelineId') pipelineId?: string,
  ) {
    return this.leads.findAll(user.id, pipelineId);
  }

  /** Board agrupado por etapa do pipeline (ou o padrão). */
  @Get('board')
  board(
    @CurrentUser() user: AuthUser,
    @Query('pipelineId') pipelineId?: string,
  ) {
    return this.leads.board(user.id, pipelineId);
  }

  @Get('stats')
  stats(
    @CurrentUser() user: AuthUser,
    @Query('pipelineId') pipelineId?: string,
  ) {
    return this.leads.stats(user.id, pipelineId);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.leads.findOne(user.id, id);
  }

  @Get(':id/events')
  events(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.leads.events(user.id, id);
  }

  @Get(':id/recommendations')
  recommendations(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.leads.recommendations(user.id, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.leads.update(user.id, id, dto);
  }

  /** Drag-and-drop: muda de etapa e posição. */
  @Patch(':id/move')
  move(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: MoveLeadDto,
  ) {
    return this.leads.move(user.id, id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.leads.remove(user.id, id);
  }
}
