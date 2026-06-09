import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { PipelinesModule } from './pipelines/pipelines.module';
import { LeadsModule } from './leads/leads.module';
import { ActivitiesModule } from './activities/activities.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { PropertiesModule } from './properties/properties.module';
import { ChatModule } from './chat/chat.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    UsersModule,
    PipelinesModule,
    LeadsModule,
    ActivitiesModule,
    AnalyticsModule,
    PropertiesModule,
    ChatModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
