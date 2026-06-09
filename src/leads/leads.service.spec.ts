import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { LeadsService } from './leads.service';
import { PrismaService } from '../prisma/prisma.service';
import { PipelinesService } from '../pipelines/pipelines.service';

const PIPELINE = {
  id: 'pipe1',
  name: 'Funil',
  stages: [
    { id: 's1', name: 'Novo', color: '#000', category: 'OPEN', position: 0, probability: 10 },
    { id: 's2', name: 'Ganho', color: '#0f0', category: 'WON', position: 1, probability: 100 },
  ],
};

describe('LeadsService', () => {
  let service: LeadsService;
  let prisma: {
    lead: {
      count: jest.Mock;
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      groupBy: jest.Mock;
    };
    stage: { findFirst: jest.Mock };
    activity: { groupBy: jest.Mock };
    leadEvent: { create: jest.Mock };
    automationRule: { findMany: jest.Mock };
  };
  let pipelines: { getOne: jest.Mock };

  beforeEach(async () => {
    prisma = {
      lead: {
        count: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        groupBy: jest.fn(),
      },
      stage: { findFirst: jest.fn() },
      activity: { groupBy: jest.fn().mockResolvedValue([]) },
      leadEvent: { create: jest.fn().mockResolvedValue({}) },
      automationRule: { findMany: jest.fn().mockResolvedValue([]) },
    };
    pipelines = { getOne: jest.fn().mockResolvedValue(PIPELINE) };

    const moduleRef = await Test.createTestingModule({
      providers: [
        LeadsService,
        { provide: PrismaService, useValue: prisma },
        { provide: PipelinesService, useValue: pipelines },
      ],
    }).compile();

    service = moduleRef.get(LeadsService);
  });

  describe('create', () => {
    it('usa a 1ª etapa do pipeline padrão quando stageId não é informado', async () => {
      prisma.lead.count.mockResolvedValue(2);
      prisma.lead.create.mockResolvedValue({ id: 'l1' });

      await service.create('owner1', { name: 'João' });

      const arg = prisma.lead.create.mock.calls[0][0];
      expect(arg.data.stageId).toBe('s1'); // primeira etapa
      expect(arg.data.position).toBe(2);
      expect(arg.data.ownerId).toBe('owner1');
    });

    it('valida o stageId informado contra o dono', async () => {
      prisma.stage.findFirst.mockResolvedValue({ id: 's2' });
      prisma.lead.count.mockResolvedValue(0);
      prisma.lead.create.mockResolvedValue({ id: 'l2' });

      await service.create('owner1', { name: 'Maria', stageId: 's2' });

      expect(prisma.stage.findFirst).toHaveBeenCalledWith({
        where: { id: 's2', pipeline: { ownerId: 'owner1' } },
      });
      expect(prisma.lead.create.mock.calls[0][0].data.stageId).toBe('s2');
    });
  });

  describe('board', () => {
    it('agrupa os leads pelas etapas do pipeline', async () => {
      prisma.lead.findMany.mockResolvedValue([
        { id: 'a', stageId: 's1' },
        { id: 'b', stageId: 's2' },
        { id: 'c', stageId: 's1' },
      ]);

      const board = await service.board('owner1');

      expect(board.pipeline.id).toBe('pipe1');
      expect(board.columns).toHaveLength(2);
      expect(board.columns[0].stage.id).toBe('s1');
      expect(board.columns[0].leads).toHaveLength(2);
      expect(board.columns[1].leads).toHaveLength(1);
    });
  });

  describe('stats', () => {
    it('calcula conversão a partir das etapas de categoria WON', async () => {
      prisma.lead.groupBy.mockResolvedValue([
        { stageId: 's1', _count: { _all: 3 }, _sum: { budget: 100 } },
        { stageId: 's2', _count: { _all: 1 }, _sum: { budget: 50 } },
      ]);

      const stats = await service.stats('owner1');

      expect(stats.total).toBe(4);
      expect(stats.won).toBe(1); // s2 é WON
      expect(stats.conversionRate).toBe(25);
      expect(stats.byStage).toHaveLength(2);
    });
  });

  describe('findOne', () => {
    it('lança NotFound quando o lead não existe', async () => {
      prisma.lead.findFirst.mockResolvedValue(null);
      await expect(service.findOne('owner1', 'x')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
