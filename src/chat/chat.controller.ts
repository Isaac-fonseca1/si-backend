import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/current-user.decorator';
import { ChatService } from './chat.service';
import { ChatRequestDto } from './dto/chat.dto';

@UseGuards(JwtAuthGuard)
@ApiTags('Chat')
@ApiBearerAuth()
@Controller('chat')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Post()
  ask(@CurrentUser() user: AuthUser, @Body() dto: ChatRequestDto) {
    return this.chat.ask(user, dto);
  }
}
