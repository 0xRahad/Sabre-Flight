import { Controller, Get } from '@nestjs/common';
import { SabreAuthService, type SabreTokenStatus } from './sabre-auth.service.js';

@Controller('sabre')
export class SabreController {
  constructor(private readonly sabreAuthService: SabreAuthService) {}

  @Get('auth/status')
  getAuthStatus(): Promise<SabreTokenStatus> {
    return this.sabreAuthService.getTokenStatus();
  }
}
