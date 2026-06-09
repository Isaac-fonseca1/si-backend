import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Snapshot completo para o dashboard (KPIs + funil + origens + timeline). */
  async dashboard(ownerId: string) {
    const leads = await this.prisma.lead.findMany({
      where: { ownerId },
      include: {
        stage: {
          select: {
            id: true,
            name: true,
            color: true,
            position: true,
            category: true,
            probability: true,
          },
        },
      },
    });

    const num = (v: unknown) => Number(v ?? 0);
    const won = leads.filter((l) => l.stage.category === 'WON');
    const lost = leads.filter((l) => l.stage.category === 'LOST');
    const open = leads.filter((l) => l.stage.category === 'OPEN');

    // ── KPIs ─────────────────────────────────────────────────────
    const [pendingTasks, overdueTasks] = await Promise.all([
      this.prisma.activity.count({ where: { ownerId, done: false } }),
      this.prisma.activity.count({
        where: { ownerId, done: false, dueAt: { lt: new Date() } },
      }),
    ]);

    const kpis = {
      totalLeads: leads.length,
      won: won.length,
      lost: lost.length,
      open: open.length,
      conversionRate: leads.length
        ? Math.round((won.length / leads.length) * 100)
        : 0,
      wonValue: won.reduce((s, l) => s + num(l.budget), 0),
      weightedValue: Math.round(
        open.reduce(
          (s, l) => s + num(l.budget) * (l.stage.probability / 100),
          0,
        ),
      ),
      pendingTasks,
      overdueTasks,
    };

    // ── Funil (por etapa, ordenado) ──────────────────────────────
    const stageMap = new Map<
      string,
      { name: string; color: string; position: number; count: number; value: number }
    >();
    for (const l of leads) {
      const s = stageMap.get(l.stage.id) ?? {
        name: l.stage.name,
        color: l.stage.color,
        position: l.stage.position,
        count: 0,
        value: 0,
      };
      s.count += 1;
      s.value += num(l.budget);
      stageMap.set(l.stage.id, s);
    }
    const funnel = [...stageMap.values()].sort(
      (a, b) => a.position - b.position,
    );

    // ── Leads por origem ─────────────────────────────────────────
    const sourceMap = new Map<string, number>();
    for (const l of leads)
      sourceMap.set(l.source, (sourceMap.get(l.source) ?? 0) + 1);
    const sources = [...sourceMap.entries()].map(([source, count]) => ({
      source,
      count,
    }));

    // ── Timeline (últimos 6 meses) ───────────────────────────────
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (5 - i), 1);
      return {
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: d.toLocaleDateString('pt-BR', { month: 'short' }),
        created: 0,
        wonValue: 0,
      };
    });
    const byKey = new Map(months.map((m) => [m.key, m]));
    const keyOf = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

    for (const l of leads) {
      const created = byKey.get(keyOf(new Date(l.createdAt)));
      if (created) created.created += 1;
      if (l.stage.category === 'WON') {
        const w = byKey.get(keyOf(new Date(l.updatedAt)));
        if (w) w.wonValue += num(l.budget);
      }
    }

    return { kpis, funnel, sources, timeline: months };
  }
}
