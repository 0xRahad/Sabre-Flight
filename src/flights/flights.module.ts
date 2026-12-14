import { Module } from '@nestjs/common';
import { SabreModule } from '../sabre/sabre.module.js';
import { FlightCacheService } from './cache/flight-cache.service.js';
import { FlightsController } from './flights.controller.js';
import { FlightsService } from './flights.service.js';

@Module({
  imports: [SabreModule],
  controllers: [FlightsController],
  providers: [FlightsService, FlightCacheService],
  exports: [FlightCacheService],
})
export class FlightsModule {}
