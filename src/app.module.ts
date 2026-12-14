import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { BookingsModule } from './bookings/bookings.module.js';
import { FlightsModule } from './flights/flights.module.js';
import { SabreModule } from './sabre/sabre.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    SabreModule,
    FlightsModule,
    BookingsModule,
  ],
})
export class AppModule {}
