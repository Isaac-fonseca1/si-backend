import { Test } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { LeadsService } from './leads.service';
import { PrismaService } from '../prisma/prisma.service';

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
  };

  beforeEach(async () => {
    prisma = {
      lead: {
        count: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        groupBy: jest.fn(),
      },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        LeadsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(LeadsService);
  });

  describe('create', () => {
    it('posiciona o novo lead no fim da coluna', async () => {
      prisma.lead.count.mockResolvedValue(3);
      prisma.lead.create.mockResolvedValue({ id: 'l1', position: 3 });

      await service.create('owner1', { name: 'João' });

      expect(prisma.lead.count).toHaveBeenCalledWith({
        where: { ownerId: 'owner1', status: 'NEW' },
      });
      const arg = prisma.lead.create.mock.calls[0][0];
      expect(arg.data.position).toBe(3);
      expect(arg.data.ownerId).toBe('owner1');
      expect(arg.data.status).toBe('NEW');
    });
  });

  describe('board', () => {
    it('agrupa os leads nas 6 colunas na ordem do funil', async () => {
      prisma.lead.findMany.mockResolvedValue([
        { id: 'a', status: 'NEW' },
        { id: 'b', status: 'WON' },
        { id: 'c', status: 'NEW' },
      ]);

      const board = await service.board('owner1');

      expect(board.columns).toHaveLength(6);
      expect(board.columns.map((c) => c.status)).toEqual([
        'NEW',
        'CONTACTED',
        'QUALIFIED',
        'NEGOTIATION',
        'WON',
        'LOST',
      ]);
      expect(board.columns[0].leads).toHaveLength(2); // NEW
      expect(board.columns[4].leads).toHaveLength(1); // WON
    });
  });

  describe('stats', () => {
    it('calcula total, ganhos e taxa de conversão', async () => {
      prisma.lead.groupBy.mockResolvedValue([
        { status: 'NEW', _count: { _all: 3 }, _sum: { budget: 100 } },
        { status: 'WON', _count: { _all: 1 }, _sum: { budget: 50 } },
      ]);

      const stats = await service.stats('owner1');

      expect(stats.total).toBe(4);
      expect(stats.won).toBe(1);
      expect(stats.conversionRate).toBe(25); // 1/4
      expect(stats.byStatus).toHaveLength(6);
    });

    it('retorna conversão 0 quando não há leads', async () => {
      prisma.lead.groupBy.mockResolvedValue([]);
      const stats = await service.stats('owner1');
      expect(stats.total).toBe(0);
      expect(stats.conversionRate).toBe(0);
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
