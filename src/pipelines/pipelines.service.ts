import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_STAGES } from './default-stages';
import {
  CreatePipelineDto,
  UpdatePipelineDto,
  CreateStageDto,
  UpdateStageDto,
  ReorderStagesDto,
} from './dto/pipeline.dto';

const pipelineInclude = {
  stages: { orderBy: { position: 'asc' as const } },
};

@Injectable()
export class PipelinesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Garante que o usuário tenha ao menos um pipeline (cria o padrão). */
  async ensureDefault(ownerId: string) {
    const count = await this.prisma.pipeline.count({ where: { ownerId } });
    if (count === 0) {
      await this.prisma.pipeline.create({
        data: {
          name: 'Funil de Vendas',
          isDefault: true,
          ownerId,
          stages: {
            create: DEFAULT_STAGES.map((s, i) => ({ ...s, position: i })),
          },
        },
      });
    }
  }

  async list(ownerId: string) {
    await this.ensureDefault(ownerId);
    return this.prisma.pipeline.findMany({
      where: { ownerId },
      include: pipelineInclude,
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
    });
  }

  /** Pipeline por id (ou o padrão, se id não informado). */
  async getOne(ownerId: string, id?: string) {
    await this.ensureDefault(ownerId);
    const pipeline = id
      ? await this.prisma.pipeline.findFirst({
          where: { id, ownerId },
          include: pipelineInclude,
        })
      : await this.prisma.pipeline.findFirst({
          where: { ownerId },
          include: pipelineInclude,
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        });
    if (!pipeline) throw new NotFoundException('Pipeline não encontrado');
    return pipeline;
  }

  async create(ownerId: string, dto: CreatePipelineDto) {
    return this.prisma.pipeline.create({
      data: {
        name: dto.name,
        description: dto.description,
        ownerId,
        stages: {
          create: DEFAULT_STAGES.map((s, i) => ({ ...s, position: i })),
        },
      },
      include: pipelineInclude,
    });
  }

  async update(ownerId: string, id: string, dto: UpdatePipelineDto) {
    await this.assertOwned(ownerId, id);
    // Apenas um pipeline padrão por usuário.
    if (dto.isDefault) {
      await this.prisma.pipeline.updateMany({
        where: { ownerId },
        data: { isDefault: false },
      });
    }
    return this.prisma.pipeline.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        isDefault: dto.isDefault,
      },
      include: pipelineInclude,
    });
  }

  async remove(ownerId: string, id: string) {
    await this.assertOwned(ownerId, id);
    const total = await this.prisma.pipeline.count({ where: { ownerId } });
    if (total <= 1) {
      throw new BadRequestException(
        'Não é possível excluir o único pipeline existente.',
      );
    }
    const leads = await this.prisma.lead.count({
      where: { stage: { pipelineId: id } },
    });
    if (leads > 0) {
      throw new BadRequestException(
        'Mova ou remova os leads deste pipeline antes de excluí-lo.',
      );
    }
    await this.prisma.pipeline.delete({ where: { id } });
    return { deleted: true };
  }

  // ── Etapas ──────────────────────────────────────────────────────

  async addStage(ownerId: string, pipelineId: string, dto: CreateStageDto) {
    await this.assertOwned(ownerId, pipelineId);
    const count = await this.prisma.stage.count({ where: { pipelineId } });
    return this.prisma.stage.create({
      data: {
        name: dto.name,
        color: dto.color ?? '#64748b',
        category: dto.category ?? 'OPEN',
        probability: dto.probability ?? 50,
        rottingDays: dto.rottingDays ?? null,
        position: count,
        pipelineId,
      },
    });
  }

  async updateStage(ownerId: string, stageId: string, dto: UpdateStageDto) {
    await this.assertStageOwned(ownerId, stageId);
    return this.prisma.stage.update({
      where: { id: stageId },
      data: {
        name: dto.name,
        color: dto.color,
        category: dto.category,
        probability: dto.probability,
        rottingDays: dto.rottingDays,
      },
    });
  }

  async removeStage(ownerId: string, stageId: string) {
    const stage = await this.assertStageOwned(ownerId, stageId);
    const stagesInPipeline = await this.prisma.stage.count({
      where: { pipelineId: stage.pipelineId },
    });
    if (stagesInPipeline <= 1) {
      throw new BadRequestException('O pipeline precisa de ao menos uma etapa.');
    }
    const leads = await this.prisma.lead.count({ where: { stageId } });
    if (leads > 0) {
      throw new BadRequestException(
        'Mova os leads desta etapa antes de excluí-la.',
      );
    }
    await this.prisma.$transaction([
      this.prisma.stage.delete({ where: { id: stageId } }),
      this.prisma.stage.updateMany({
        where: {
          pipelineId: stage.pipelineId,
          position: { gt: stage.position },
        },
        data: { position: { decrement: 1 } },
      }),
    ]);
    return { deleted: true };
  }

  async reorderStages(
    ownerId: string,
    pipelineId: string,
    dto: ReorderStagesDto,
  ) {
    await this.assertOwned(ownerId, pipelineId);
    await this.prisma.$transaction(
      dto.stageIds.map((id, index) =>
        this.prisma.stage.update({
          where: { id },
          data: { position: index },
        }),
      ),
    );
    return this.getOne(ownerId, pipelineId);
  }

  // ── Helpers de propriedade ──────────────────────────────────────

  private async assertOwned(ownerId: string, pipelineId: string) {
    const pipeline = await this.prisma.pipeline.findFirst({
      where: { id: pipelineId, ownerId },
    });
    if (!pipeline) throw new NotFoundException('Pipeline não encontrado');
    return pipeline;
  }

  private async assertStageOwned(ownerId: string, stageId: string) {
    const stage = await this.prisma.stage.findFirst({
      where: { id: stageId, pipeline: { ownerId } },
    });
    if (!stage) throw new NotFoundException('Etapa não encontrada');
    return stage;
  }
}
