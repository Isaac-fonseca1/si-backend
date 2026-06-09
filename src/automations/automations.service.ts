import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAutomationDto, UpdateAutomationDto } from './dto/automation.dto';

@Injectable()
export class AutomationsService {
  constructor(private readonly prisma: PrismaService) {}

  list(ownerId: string) {
    return this.prisma.automationRule.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'desc' },
    });
  }

  create(ownerId: string, dto: CreateAutomationDto) {
    return this.prisma.automationRule.create({ data: { ...dto, ownerId } });
  }

  async update(ownerId: string, id: string, dto: UpdateAutomationDto) {
    await this.assertOwned(ownerId, id);
    return this.prisma.automationRule.update({ where: { id }, data: dto });
  }

  async remove(ownerId: string, id: string) {
    await this.assertOwned(ownerId, id);
    await this.prisma.automationRule.delete({ where: { id } });
    return { deleted: true };
  }

  private async assertOwned(ownerId: string, id: string) {
    const rule = await this.prisma.automationRule.findFirst({
      where: { id, ownerId },
    });
    if (!rule) throw new NotFoundException('Automação não encontrada');
    return rule;
  }
}
