import { Body, Controller, Post } from '@nestjs/common';
import { BookingsService, type BookingResponse } from './bookings.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  create(@Body() dto: CreateBookingDto): Promise<BookingResponse> {
    return this.bookingsService.createBooking(dto);
  }
}
