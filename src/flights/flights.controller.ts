import { Body, Controller, Post } from '@nestjs/common';
import { SearchFlightsDto } from './dto/search-flights.dto.js';
import { FlightsService } from './flights.service.js';
import type { FlightSearchResponse } from './types/sabre-search-response.type.js';

@Controller('flights')
export class FlightsController {
  constructor(private readonly flightsService: FlightsService) {}

  @Post('search')
  search(@Body() dto: SearchFlightsDto): Promise<FlightSearchResponse> {
    return this.flightsService.searchFlights(dto);
  }
}
