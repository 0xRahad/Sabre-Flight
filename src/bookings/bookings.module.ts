import { Module } from '@nestjs/common';
import { FlightsModule } from '../flights/flights.module.js';
import { SabreModule } from '../sabre/sabre.module.js';
import { BookingsController } from './bookings.controller.js';
import { BookingsService } from './bookings.service.js';

@Module({
  imports: [SabreModule, FlightsModule],
  controllers: [BookingsController],
  providers: [BookingsService],
})
export class BookingsModule {}
