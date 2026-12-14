import { Module } from '@nestjs/common';
import { SabreAuthService } from './sabre-auth.service.js';
import { SabreController } from './sabre.controller.js';

@Module({
  controllers: [SabreController],
  providers: [SabreAuthService],
  exports: [SabreAuthService],
})
export class SabreModule {}
