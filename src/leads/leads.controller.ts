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
import { LeadStatus } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { LeadsService } from './leads.service';
import { CreateLeadDto, UpdateLeadDto, MoveLeadDto } from './dto/lead.dto';

@UseGuards(JwtAuthGuard)
@Controller('leads')
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateLeadDto) {
    return this.leads.create(user.id, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: LeadStatus,
  ) {
    return this.leads.findAll(user.id, status);
  }

  /** Board agrupado por coluna — usado direto pelo Kanban. */
  @Get('board')
  board(@CurrentUser() user: AuthUser) {
    return this.leads.board(user.id);
  }

  @Get('stats')
  stats(@CurrentUser() user: AuthUser) {
    return this.leads.stats(user.id);
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.leads.findOne(user.id, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.leads.update(user.id, id, dto);
  }

  /** Drag-and-drop: muda coluna e posição. */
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
