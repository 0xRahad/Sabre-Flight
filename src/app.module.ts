import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SabreModule } from './sabre/sabre.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    SabreModule,
  ],
})
export class AppModule {}
