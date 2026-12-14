import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { FlightsModule } from './flights/flights.module.js';
import { SabreModule } from './sabre/sabre.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    SabreModule,
    FlightsModule,
  ],
})
export class AppModule {}
