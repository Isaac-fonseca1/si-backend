import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  /** Healthcheck — usado pelo docker-compose e por monitoramento. */
  @Get('health')
  health() {
    return {
      status: 'ok',
      service: 'si-backend',
      timestamp: new Date().toISOString(),
    };
  }
}
