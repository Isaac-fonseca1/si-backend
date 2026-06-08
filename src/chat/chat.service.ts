import {
  Injectable,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LeadsService } from '../leads/leads.service';
import { PropertiesService } from '../properties/properties.service';
import { AuthUser } from '../auth/current-user.decorator';
import { ChatRequestDto } from './dto/chat.dto';

/**
 * Orquestra o ChatBot: coleta o contexto de negócio do usuário (funil de leads
 * + imóveis) no banco e encaminha para o microsserviço de IA (FastAPI/Groq),
 * que gera a resposta fundamentada nesses dados.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly aiUrl: string;

  constructor(
    private readonly config: ConfigService,
    private readonly leads: LeadsService,
    private readonly properties: PropertiesService,
  ) {
    this.aiUrl =
      this.config.get<string>('AI_SERVICE_URL') ?? 'http://localhost:8000';
  }

  async ask(user: AuthUser, dto: ChatRequestDto) {
    const context = await this.buildContext(user);

    let res: Response;
    try {
      res = await fetch(`${this.aiUrl}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: dto.message,
          history: dto.history ?? [],
          context,
        }),
      });
    } catch (err) {
      this.logger.error(`Falha ao contatar o serviço de IA: ${err}`);
      throw new ServiceUnavailableException(
        'O assistente de IA está indisponível no momento.',
      );
    }

    if (!res.ok) {
      const body = await res.text();
      this.logger.error(`IA respondeu ${res.status}: ${body}`);
      throw new ServiceUnavailableException(
        'O assistente de IA retornou um erro.',
      );
    }

    return res.json();
  }

  /** Snapshot enxuto do CRM do usuário para fundamentar o assistente. */
  private async buildContext(user: AuthUser) {
    const [stats, leads, properties] = await Promise.all([
      this.leads.stats(user.id),
      this.leads.findAll(user.id),
      this.properties.findAll({}),
    ]);

    return {
      user: { name: user.name },
      stats,
      leads: leads.slice(0, 50).map((l) => ({
        name: l.name,
        status: l.stage?.name ?? '',
        company: l.company ?? null,
        priority: l.priority,
        source: l.source,
        budget: l.budget ? Number(l.budget) : null,
        property: l.property?.title ?? null,
      })),
      properties: properties.slice(0, 30).map((p) => ({
        title: p.title,
        type: p.type,
        purpose: p.purpose,
        price: Number(p.price),
        bedrooms: p.bedrooms,
        city: p.city,
        neighborhood: p.neighborhood,
      })),
    };
  }
}
