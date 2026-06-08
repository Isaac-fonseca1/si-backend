import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { DecimalInterceptor } from './common/decimal.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  // Todas as rotas sob /api
  app.setGlobalPrefix('api');

  // CORS para o frontend Next.js
  app.enableCors({
    origin: config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000',
    credentials: true,
  });

  // Decimal (budget, price) → number no JSON de resposta
  app.useGlobalInterceptors(new DecimalInterceptor());

  // Validação automática dos DTOs + remoção de campos não declarados
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = config.get<number>('PORT') ?? 3001;
  await app.listen(port);
  console.log(`🚀 Backend SI rodando em http://localhost:${port}/api`);
}
bootstrap();
