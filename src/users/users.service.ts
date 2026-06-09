import {
  Injectable,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../auth/current-user.decorator';
import { CreateMemberDto } from './dto/user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Admin adiciona um corretor à equipe. */
  async createMember(actor: AuthUser, dto: CreateMemberDto) {
    if (actor.role !== 'ADMIN') {
      throw new ForbiddenException(
        'Apenas administradores podem adicionar membros.',
      );
    }
    const exists = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (exists) throw new ConflictException('E-mail já cadastrado');

    const password = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        password,
        role: dto.role ?? 'AGENT',
      },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });
    return user;
  }
}
