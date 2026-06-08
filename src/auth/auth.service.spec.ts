import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

jest.mock('bcrypt');

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      create: jest.Mock;
    };
  };
  let jwt: { signAsync: jest.Mock };

  beforeEach(async () => {
    prisma = {
      user: { findUnique: jest.fn(), create: jest.fn() },
    };
    jwt = { signAsync: jest.fn().mockResolvedValue('signed.jwt.token') };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwt },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  describe('register', () => {
    it('cria o usuário com senha hasheada e retorna token', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      (bcrypt.hash as jest.Mock).mockResolvedValue('hashed');
      prisma.user.create.mockResolvedValue({
        id: 'u1',
        name: 'Ana',
        email: 'ana@x.com',
        password: 'hashed',
      });

      const result = await service.register({
        name: 'Ana',
        email: 'ana@x.com',
        password: 'secret123',
      });

      expect(bcrypt.hash).toHaveBeenCalledWith('secret123', 10);
      expect(prisma.user.create).toHaveBeenCalledWith({
        data: { name: 'Ana', email: 'ana@x.com', password: 'hashed' },
      });
      expect(result.access_token).toBe('signed.jwt.token');
      expect(result.user).toEqual({
        id: 'u1',
        email: 'ana@x.com',
        name: 'Ana',
      });
      // a senha nunca deve vazar na resposta
      expect(JSON.stringify(result)).not.toContain('hashed');
    });

    it('rejeita e-mail já cadastrado', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      await expect(
        service.register({ name: 'A', email: 'a@x.com', password: '123456' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('login', () => {
    it('retorna token quando a senha confere', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        name: 'Ana',
        email: 'ana@x.com',
        password: 'hashed',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.login({
        email: 'ana@x.com',
        password: 'secret123',
      });

      expect(bcrypt.compare).toHaveBeenCalledWith('secret123', 'hashed');
      expect(result.access_token).toBe('signed.jwt.token');
    });

    it('rejeita usuário inexistente', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(
        service.login({ email: 'x@x.com', password: '123456' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejeita senha incorreta', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        password: 'hashed',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      await expect(
        service.login({ email: 'ana@x.com', password: 'errada' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });
});
