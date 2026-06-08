import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/** Módulo global — PrismaService disponível em toda a aplicação. */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
