import { Injectable, NotFoundException } from '@nestjs/common';
import { LeadStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateLeadDto, UpdateLeadDto, MoveLeadDto } from './dto/lead.dto';

/** Ordem das colunas do Kanban (também usada como contrato com o frontend). */
export const LEAD_STATUSES: LeadStatus[] = [
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'NEGOTIATION',
  'WON',
  'LOST',
];

@Injectable()
export class LeadsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Cria um lead no fim da coluna informada (ou NEW). */
  async create(ownerId: string, dto: CreateLeadDto) {
    const status = dto.status ?? 'NEW';
    const count = await this.prisma.lead.count({ where: { ownerId, status } });

    return this.prisma.lead.create({
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        status,
        source: dto.source ?? 'WEBSITE',
        budget: dto.budget,
        notes: dto.notes,
        propertyId: dto.propertyId,
        position: count,
        ownerId,
      },
      include: { property: true },
    });
  }

  /** Lista plana (com filtro opcional por status), ordenada para o Kanban. */
  findAll(ownerId: string, status?: LeadStatus) {
    return this.prisma.lead.findMany({
      where: { ownerId, ...(status ? { status } : {}) },
      orderBy: [{ status: 'asc' }, { position: 'asc' }],
      include: { property: true },
    });
  }

  /** Estrutura agrupada por coluna — formato direto do board Kanban. */
  async board(ownerId: string) {
    const leads = await this.findAll(ownerId);
    const columns = LEAD_STATUSES.map((status) => ({
      status,
      leads: leads.filter((l) => l.status === status),
    }));
    return { columns };
  }

  async findOne(ownerId: string, id: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, ownerId },
      include: { property: true },
    });
    if (!lead) throw new NotFoundException('Lead não encontrado');
    return lead;
  }

  async update(ownerId: string, id: string, dto: UpdateLeadDto) {
    await this.findOne(ownerId, id);
    return this.prisma.lead.update({
      where: { id },
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        status: dto.status,
        source: dto.source,
        budget: dto.budget,
        notes: dto.notes,
        propertyId: dto.propertyId ?? undefined,
      },
      include: { property: true },
    });
  }

  /**
   * Move o lead para outra coluna/posição, reindexando os vizinhos de forma
   * atômica (transação) para manter a ordem consistente no Kanban.
   */
  async move(ownerId: string, id: string, dto: MoveLeadDto) {
    const lead = await this.findOne(ownerId, id);
    const { status: toStatus, position: toPos } = dto;

    return this.prisma.$transaction(async (tx) => {
      // Abre espaço removendo o lead da coluna de origem.
      await tx.lead.updateMany({
        where: {
          ownerId,
          status: lead.status,
          position: { gt: lead.position },
        },
        data: { position: { decrement: 1 } },
      });

      // Empurra os cards da coluna destino a partir da posição alvo.
      await tx.lead.updateMany({
        where: { ownerId, status: toStatus, position: { gte: toPos } },
        data: { position: { increment: 1 } },
      });

      return tx.lead.update({
        where: { id },
        data: { status: toStatus, position: toPos },
        include: { property: true },
      });
    });
  }

  async remove(ownerId: string, id: string) {
    const lead = await this.findOne(ownerId, id);
    await this.prisma.$transaction([
      this.prisma.lead.delete({ where: { id } }),
      this.prisma.lead.updateMany({
        where: {
          ownerId,
          status: lead.status,
          position: { gt: lead.position },
        },
        data: { position: { decrement: 1 } },
      }),
    ]);
    return { deleted: true };
  }

  /** Métricas do funil — consumidas pelo dashboard e pelo ChatBot de IA. */
  async stats(ownerId: string) {
    const grouped = await this.prisma.lead.groupBy({
      by: ['status'],
      where: { ownerId },
      _count: { _all: true },
      _sum: { budget: true },
    });

    const byStatus = LEAD_STATUSES.map((status) => {
      const g = grouped.find((x) => x.status === status);
      return {
        status,
        count: g?._count._all ?? 0,
        totalBudget: Number(g?._sum.budget ?? 0),
      };
    });

    const total = byStatus.reduce((acc, s) => acc + s.count, 0);
    const won = byStatus.find((s) => s.status === 'WON')?.count ?? 0;
    const conversionRate = total ? Math.round((won / total) * 100) : 0;

    return { total, won, conversionRate, byStatus };
  }
}
