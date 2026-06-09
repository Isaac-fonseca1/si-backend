import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { LeadEventType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PipelinesService } from '../pipelines/pipelines.service';
import { CreateLeadDto, UpdateLeadDto, MoveLeadDto } from './dto/lead.dto';

const leadInclude = { property: true, stage: true };

@Injectable()
export class LeadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pipelines: PipelinesService,
  ) {}

  /** Registra um evento no histórico do negócio. */
  private logEvent(
    leadId: string,
    actorId: string,
    type: LeadEventType,
    message: string,
  ) {
    return this.prisma.leadEvent.create({
      data: { leadId, actorId, type, message },
    });
  }

  /** Dispara as automações ativas para um gatilho. */
  private async runAutomations(
    ownerId: string,
    trigger: 'LEAD_CREATED' | 'STAGE_ENTERED',
    leadId: string,
    leadName: string,
    stageId?: string,
  ) {
    const rules = await this.prisma.automationRule.findMany({
      where: {
        ownerId,
        active: true,
        trigger,
        ...(trigger === 'STAGE_ENTERED' ? { stageId } : {}),
      },
    });
    for (const rule of rules) {
      if (rule.action === 'CREATE_TASK' && rule.taskTitle) {
        await this.prisma.activity.create({
          data: {
            type: 'TASK',
            title: rule.taskTitle,
            dueAt:
              rule.taskDueInDays != null
                ? new Date(Date.now() + rule.taskDueInDays * 86_400_000)
                : null,
            leadId,
            ownerId,
          },
        });
      } else if (rule.action === 'NOTIFY') {
        await this.prisma.notification.create({
          data: {
            type: 'AUTOMATION',
            title: rule.name,
            message:
              rule.notifyMessage ?? `Automação disparada em "${leadName}"`,
            userId: ownerId,
          },
        });
      }
    }
  }

  /** Acrescenta campos derivados de "rotting" (dias parado + flag). */
  private decorate<
    T extends {
      stageChangedAt: Date;
      stage?: { rottingDays: number | null } | null;
    },
  >(lead: T) {
    const daysInStage = Math.floor(
      (Date.now() - new Date(lead.stageChangedAt).getTime()) / 86_400_000,
    );
    const rottingDays = lead.stage?.rottingDays ?? null;
    return {
      ...lead,
      daysInStage,
      isRotting: rottingDays != null && rottingDays > 0 && daysInStage > rottingDays,
    };
  }

  /** Valida que a etapa pertence ao usuário; ou resolve a 1ª etapa padrão. */
  private async resolveStageId(
    ownerId: string,
    stageId?: string,
  ): Promise<string> {
    if (stageId) {
      const stage = await this.prisma.stage.findFirst({
        where: { id: stageId, pipeline: { ownerId } },
      });
      if (!stage) throw new BadRequestException('Etapa inválida');
      return stage.id;
    }
    const pipeline = await this.pipelines.getOne(ownerId);
    const first = pipeline.stages[0];
    if (!first) throw new BadRequestException('Pipeline sem etapas');
    return first.id;
  }

  async create(ownerId: string, dto: CreateLeadDto) {
    const stageId = await this.resolveStageId(ownerId, dto.stageId);
    const count = await this.prisma.lead.count({ where: { ownerId, stageId } });

    const lead = await this.prisma.lead.create({
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        company: dto.company,
        source: dto.source ?? 'WEBSITE',
        priority: dto.priority ?? 'MEDIUM',
        budget: dto.budget,
        notes: dto.notes,
        tags: dto.tags ?? [],
        expectedCloseDate: dto.expectedCloseDate
          ? new Date(dto.expectedCloseDate)
          : null,
        propertyId: dto.propertyId,
        stageId,
        position: count,
        ownerId,
      },
      include: leadInclude,
    });
    await this.logEvent(lead.id, ownerId, 'CREATED', 'Negócio criado');
    await this.runAutomations(ownerId, 'LEAD_CREATED', lead.id, lead.name);
    return this.decorate(lead);
  }

  /** Lista plana dos leads de um pipeline, ordenada para o Kanban. */
  async findAll(ownerId: string, pipelineId?: string) {
    const leads = await this.prisma.lead.findMany({
      where: {
        ownerId,
        ...(pipelineId ? { stage: { pipelineId } } : {}),
      },
      orderBy: [{ position: 'asc' }],
      include: leadInclude,
    });
    if (!leads.length) return [];

    // Contagem de tarefas pendentes/atrasadas por lead (1 query cada).
    const leadIds = leads.map((l) => l.id);
    const now = new Date();
    const [open, overdue] = await Promise.all([
      this.prisma.activity.groupBy({
        by: ['leadId'],
        where: { leadId: { in: leadIds }, done: false },
        _count: { _all: true },
      }),
      this.prisma.activity.groupBy({
        by: ['leadId'],
        where: { leadId: { in: leadIds }, done: false, dueAt: { lt: now } },
        _count: { _all: true },
      }),
    ]);
    const openMap = new Map(open.map((o) => [o.leadId, o._count._all]));
    const overdueMap = new Map(overdue.map((o) => [o.leadId, o._count._all]));

    return leads.map((l) => ({
      ...this.decorate(l),
      openTasks: openMap.get(l.id) ?? 0,
      overdueTasks: overdueMap.get(l.id) ?? 0,
    }));
  }

  /** Board agrupado por etapa do pipeline selecionado (ou o padrão). */
  async board(ownerId: string, pipelineId?: string) {
    const pipeline = await this.pipelines.getOne(ownerId, pipelineId);
    const leads = await this.findAll(ownerId, pipeline.id);
    return {
      pipeline: { id: pipeline.id, name: pipeline.name },
      columns: pipeline.stages.map((stage) => ({
        stage,
        leads: leads.filter((l) => l.stageId === stage.id),
      })),
    };
  }

  async findOne(ownerId: string, id: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, ownerId },
      include: leadInclude,
    });
    if (!lead) throw new NotFoundException('Lead não encontrado');
    return this.decorate(lead);
  }

  async update(ownerId: string, id: string, dto: UpdateLeadDto) {
    await this.findOne(ownerId, id);
    const stageId = dto.stageId
      ? await this.resolveStageId(ownerId, dto.stageId)
      : undefined;

    const lead = await this.prisma.lead.update({
      where: { id },
      data: {
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        company: dto.company,
        source: dto.source,
        priority: dto.priority,
        budget: dto.budget,
        notes: dto.notes,
        tags: dto.tags,
        expectedCloseDate: dto.expectedCloseDate
          ? new Date(dto.expectedCloseDate)
          : undefined,
        propertyId: dto.propertyId ?? undefined,
        stageId,
      },
      include: leadInclude,
    });
    await this.logEvent(lead.id, ownerId, 'UPDATED', 'Negócio atualizado');
    return this.decorate(lead);
  }

  /** Move o lead para outra etapa/posição, reindexando os vizinhos. */
  async move(ownerId: string, id: string, dto: MoveLeadDto) {
    const lead = await this.findOne(ownerId, id);
    const toStageId = await this.resolveStageId(ownerId, dto.stageId);
    const toPos = dto.position;

    const result = await this.prisma.$transaction(async (tx) => {
      // Fecha o buraco na etapa de origem.
      await tx.lead.updateMany({
        where: {
          ownerId,
          stageId: lead.stageId,
          position: { gt: lead.position },
        },
        data: { position: { decrement: 1 } },
      });
      // Abre espaço na etapa de destino.
      await tx.lead.updateMany({
        where: { ownerId, stageId: toStageId, position: { gte: toPos } },
        data: { position: { increment: 1 } },
      });
      const moved = await tx.lead.update({
        where: { id },
        data: {
          stageId: toStageId,
          position: toPos,
          // reinicia o "rotting" só quando troca de etapa
          ...(toStageId !== lead.stageId
            ? { stageChangedAt: new Date() }
            : {}),
        },
        include: leadInclude,
      });
      return this.decorate(moved);
    });

    if (toStageId !== lead.stageId) {
      await this.logEvent(
        id,
        ownerId,
        'STAGE_CHANGED',
        `Moveu de "${lead.stage.name}" para "${result.stage.name}"`,
      );
      // Negócio ganho → notificação
      if (
        result.stage?.category === 'WON' &&
        lead.stage.category !== 'WON'
      ) {
        await this.prisma.notification.create({
          data: {
            type: 'DEAL_WON',
            title: 'Negócio ganho! 🎉',
            message: `"${result.name}" avançou para ${result.stage.name}.`,
            userId: ownerId,
          },
        });
      }
      // Automações por entrada de etapa
      await this.runAutomations(
        ownerId,
        'STAGE_ENTERED',
        id,
        result.name,
        toStageId,
      );
    }
    return result;
  }

  async remove(ownerId: string, id: string) {
    const lead = await this.findOne(ownerId, id);
    await this.prisma.$transaction([
      this.prisma.lead.delete({ where: { id } }),
      this.prisma.lead.updateMany({
        where: {
          ownerId,
          stageId: lead.stageId,
          position: { gt: lead.position },
        },
        data: { position: { decrement: 1 } },
      }),
    ]);
    return { deleted: true };
  }

  /** Métricas do funil por etapa — dashboard e ChatBot de IA. */
  async stats(ownerId: string, pipelineId?: string) {
    const pipeline = await this.pipelines.getOne(ownerId, pipelineId);
    const grouped = await this.prisma.lead.groupBy({
      by: ['stageId'],
      where: { ownerId, stage: { pipelineId: pipeline.id } },
      _count: { _all: true },
      _sum: { budget: true },
    });

    const byStage = pipeline.stages.map((stage) => {
      const g = grouped.find((x) => x.stageId === stage.id);
      return {
        stageId: stage.id,
        name: stage.name,
        color: stage.color,
        category: stage.category,
        probability: stage.probability,
        count: g?._count._all ?? 0,
        totalBudget: Number(g?._sum.budget ?? 0),
      };
    });

    const total = byStage.reduce((acc, s) => acc + s.count, 0);
    const won = byStage
      .filter((s) => s.category === 'WON')
      .reduce((acc, s) => acc + s.count, 0);
    const conversionRate = total ? Math.round((won / total) * 100) : 0;

    // Previsão ponderada: Σ (orçamento da etapa × probabilidade)
    const weightedValue = Math.round(
      byStage.reduce((acc, s) => acc + s.totalBudget * (s.probability / 100), 0),
    );

    return {
      pipeline: { id: pipeline.id, name: pipeline.name },
      total,
      won,
      conversionRate,
      weightedValue,
      byStage,
    };
  }

  /** Importa leads em lote (CSV) na 1ª etapa do pipeline padrão. */
  async importLeads(
    ownerId: string,
    rows: {
      name: string;
      email?: string;
      phone?: string;
      company?: string;
      budget?: number;
      source?: string;
    }[],
  ) {
    const stageId = await this.resolveStageId(ownerId);
    const validSources = [
      'WEBSITE',
      'WHATSAPP',
      'REFERRAL',
      'SOCIAL',
      'PORTAL',
      'OTHER',
    ];
    let position = await this.prisma.lead.count({ where: { ownerId, stageId } });
    let created = 0;
    let skipped = 0;

    for (const r of rows) {
      if (!r.name?.trim()) {
        skipped++;
        continue;
      }
      const source = validSources.includes((r.source ?? '').toUpperCase())
        ? (r.source!.toUpperCase() as never)
        : ('OTHER' as never);
      await this.prisma.lead.create({
        data: {
          name: r.name.trim(),
          email: r.email || null,
          phone: r.phone || null,
          company: r.company || null,
          budget: r.budget ?? null,
          source,
          stageId,
          position: position++,
          ownerId,
        },
      });
      created++;
    }

    if (created > 0) {
      await this.prisma.notification.create({
        data: {
          type: 'SYSTEM',
          title: 'Importação concluída',
          message: `${created} lead(s) importado(s)${skipped ? `, ${skipped} ignorado(s)` : ''}.`,
          userId: ownerId,
        },
      });
    }
    return { created, skipped };
  }

  /** Histórico (audit log) do negócio. */
  async events(ownerId: string, leadId: string) {
    await this.findOne(ownerId, leadId);
    return this.prisma.leadEvent.findMany({
      where: { leadId },
      orderBy: { createdAt: 'desc' },
      include: { actor: { select: { name: true } } },
    });
  }

  /** Imóveis compatíveis com o orçamento do lead, ranqueados por proximidade. */
  async recommendations(ownerId: string, leadId: string) {
    const lead = await this.findOne(ownerId, leadId);
    const budget = lead.budget ? Number(lead.budget) : null;
    const properties = await this.prisma.property.findMany({
      where: { active: true },
    });

    if (!budget) return properties.slice(0, 6);

    return properties
      .map((p) => ({ p, price: Number(p.price) }))
      .filter((x) => x.price <= budget * 1.15) // até 15% acima do orçamento
      .sort((a, b) => Math.abs(a.price - budget) - Math.abs(b.price - budget))
      .slice(0, 6)
      .map((x) => x.p);
  }
}
