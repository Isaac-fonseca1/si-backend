import { Module } from '@nestjs/common';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { LeadsModule } from '../leads/leads.module';
import { PropertiesModule } from '../properties/properties.module';

@Module({
  imports: [LeadsModule, PropertiesModule],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
