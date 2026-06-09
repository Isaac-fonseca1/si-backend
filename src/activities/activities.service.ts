import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateActivityDto,
  UpdateActivityDto,
  ListActivityDto,
} from './dto/activity.dto';

@Injectable()
export class ActivitiesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Marca se a atividade está atrasada (pendente e vencida). */
  private decorate<T extends { done: boolean; dueAt: Date | null }>(a: T) {
    return {
      ...a,
      overdue: !a.done && !!a.dueAt && new Date(a.dueAt).getTime() < Date.now(),
    };
  }

  private async assertLeadOwned(ownerId: string, leadId: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id: leadId, ownerId },
    });
    if (!lead) throw new BadRequestException('Lead inválido');
  }

  async create(ownerId: string, dto: CreateActivityDto) {
    await this.assertLeadOwned(ownerId, dto.leadId);
    const activity = await this.prisma.activity.create({
      data: {
        type: dto.type ?? 'TASK',
        title: dto.title,
        notes: dto.notes,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
        leadId: dto.leadId,
        ownerId,
      },
    });
    return this.decorate(activity);
  }

  /** Lista por lead (timeline) ou por escopo (agenda). */
  async list(ownerId: string, query: ListActivityDto) {
    const where: Prisma.ActivityWhereInput = { ownerId };

    if (query.leadId) where.leadId = query.leadId;

    const now = new Date();
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(now);
    endOfDay.setHours(23, 59, 59, 999);

    switch (query.scope) {
      case 'today':
        where.done = false;
        where.dueAt = { gte: startOfDay, lte: endOfDay };
        break;
      case 'overdue':
        where.done = false;
        where.dueAt = { lt: startOfDay };
        break;
      case 'upcoming':
        where.done = false;
        where.dueAt = { gt: endOfDay };
        break;
      case 'open':
        where.done = false;
        break;
      case 'done':
        where.done = true;
        break;
    }

    const activities = await this.prisma.activity.findMany({
      where,
      orderBy: query.leadId
        ? [{ done: 'asc' }, { dueAt: 'asc' }, { createdAt: 'desc' }]
        : [{ dueAt: 'asc' }],
      include: query.leadId
        ? undefined
        : { lead: { select: { id: true, name: true } } },
    });
    return activities.map((a) => this.decorate(a));
  }

  private async getOwned(ownerId: string, id: string) {
    const activity = await this.prisma.activity.findFirst({
      where: { id, ownerId },
    });
    if (!activity) throw new NotFoundException('Atividade não encontrada');
    return activity;
  }

  async update(ownerId: string, id: string, dto: UpdateActivityDto) {
    await this.getOwned(ownerId, id);
    const activity = await this.prisma.activity.update({
      where: { id },
      data: {
        type: dto.type,
        title: dto.title,
        notes: dto.notes,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : undefined,
        ...(dto.done !== undefined
          ? { done: dto.done, doneAt: dto.done ? new Date() : null }
          : {}),
      },
    });
    return this.decorate(activity);
  }

  /** Alterna concluída/pendente. */
  async toggle(ownerId: string, id: string) {
    const activity = await this.getOwned(ownerId, id);
    const done = !activity.done;
    const updated = await this.prisma.activity.update({
      where: { id },
      data: { done, doneAt: done ? new Date() : null },
    });
    if (done) {
      await this.prisma.leadEvent.create({
        data: {
          leadId: activity.leadId,
          actorId: ownerId,
          type: 'ACTIVITY_DONE',
          message: `Concluiu: ${activity.title}`,
        },
      });
    }
    return this.decorate(updated);
  }

  async remove(ownerId: string, id: string) {
    await this.getOwned(ownerId, id);
    await this.prisma.activity.delete({ where: { id } });
    return { deleted: true };
  }
}
