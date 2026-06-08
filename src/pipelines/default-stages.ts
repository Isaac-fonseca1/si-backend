import { StageCategory } from '@prisma/client';

/** Etapas criadas por padrão em todo novo pipeline. */
export const DEFAULT_STAGES: {
  name: string;
  color: string;
  category: StageCategory;
}[] = [
  { name: 'Novo', color: '#64748b', category: 'OPEN' },
  { name: 'Em contato', color: '#3b82f6', category: 'OPEN' },
  { name: 'Qualificado', color: '#8b5cf6', category: 'OPEN' },
  { name: 'Negociação', color: '#f59e0b', category: 'OPEN' },
  { name: 'Ganho', color: '#10b981', category: 'WON' },
  { name: 'Perdido', color: '#ef4444', category: 'LOST' },
];
