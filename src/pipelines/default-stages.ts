import { StageCategory } from '@prisma/client';

/** Etapas criadas por padrão em todo novo pipeline. */
export const DEFAULT_STAGES: {
  name: string;
  color: string;
  category: StageCategory;
  probability: number;
  rottingDays: number | null;
}[] = [
  { name: 'Novo', color: '#64748b', category: 'OPEN', probability: 10, rottingDays: 7 },
  { name: 'Em contato', color: '#3b82f6', category: 'OPEN', probability: 25, rottingDays: 7 },
  { name: 'Qualificado', color: '#8b5cf6', category: 'OPEN', probability: 50, rottingDays: 14 },
  { name: 'Negociação', color: '#f59e0b', category: 'OPEN', probability: 75, rottingDays: 14 },
  { name: 'Ganho', color: '#10b981', category: 'WON', probability: 100, rottingDays: null },
  { name: 'Perdido', color: '#ef4444', category: 'LOST', probability: 0, rottingDays: null },
];
