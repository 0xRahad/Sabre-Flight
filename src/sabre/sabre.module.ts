import { Module } from '@nestjs/common';
import { SabreAuthService } from './sabre-auth.service.js';
import { SabreController } from './sabre.controller.js';
import { SabreHttpService } from './sabre-http.service.js';

@Module({
  controllers: [SabreController],
  providers: [SabreAuthService, SabreHttpService],
  exports: [SabreAuthService, SabreHttpService],
})
export class SabreModule {}
