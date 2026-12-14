import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FlightCacheService } from '../flights/cache/flight-cache.service.js';
import { decodeOfferToken } from '../flights/parsers/sabre-bfm.parser.js';
import type { NormalizedFlightOffer } from '../flights/types/sabre-search-response.type.js';
import { SabreHttpService } from '../sabre/sabre-http.service.js';
import { CreateBookingDto } from './dto/create-booking.dto.js';

interface SabreCreatePnrResponse {
  CreatePassengerNameRecordRS?: {
    ApplicationResults?: {
      status?: string;
      Error?: Array<{
        SystemSpecificResults?: Array<{
          Message?: Array<{ content?: string }>;
        }>;
      }>;
    };
    ItineraryRef?: {
      ID?: string;
    };
  };
}

export interface BookingResponse {
  pnr: string;
  status: string;
  offerId: number;
  price: number | null;
  currency: string | null;
}

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly sabreHttpService: SabreHttpService,
    private readonly flightCacheService: FlightCacheService,
    private readonly configService: ConfigService,
  ) {}

  async createBooking(dto: CreateBookingDto): Promise<BookingResponse> {
    const tokenPayload = decodeOfferToken(dto.offerToken);
    if (!tokenPayload || tokenPayload.searchId !== dto.searchId) {
      throw new BadRequestException('Invalid offerToken');
    }

    const offer = await this.flightCacheService.getOffer(
      tokenPayload.searchId,
      tokenPayload.offerId,
    );
    if (!offer) {
      throw new NotFoundException('Cached flight offer not found or expired');
    }

    const payload = this.buildCreatePnrPayload(dto, offer);
    const response = await this.sabreHttpService.post<SabreCreatePnrResponse>(
      '/v2.4.0/passenger/records?mode=create',
      payload,
    );

    const rs = response.CreatePassengerNameRecordRS;
    const pnr = rs?.ItineraryRef?.ID;
    const status = rs?.ApplicationResults?.status ?? 'Unknown';

    if (!pnr) {
      const errorMessages =
        rs?.ApplicationResults?.Error?.flatMap(
          (e) => e.SystemSpecificResults?.flatMap((s) => s.Message?.map((m) => m.content) ?? []) ?? [],
        ).filter(Boolean) ?? [];

      this.logger.warn(`Sabre CreatePNR failed (${status}): ${JSON.stringify(errorMessages)}`);
      throw new BadGatewayException(
        errorMessages[0] ?? 'Sabre failed to create PNR',
      );
    }

    return {
      pnr,
      status,
      offerId: offer.id,
      price: offer.price,
      currency: offer.currency,
    };
  }

  private buildCreatePnrPayload(
    dto: CreateBookingDto,
    offer: NormalizedFlightOffer,
  ): Record<string, unknown> {
    const pcc = this.configService.get<string>('SABRE_PCC') ?? '';
    const partySize = dto.passengers.length;
    const leadPassenger = dto.passengers[0];

    const flightSegments = offer.legs.flatMap((leg) =>
      leg.segments.map((seg) => ({
        DepartureDateTime: this.stripTimezoneOffset(seg.departureDateTime),
        ArrivalDateTime: this.stripTimezoneOffset(seg.arrivalDateTime),
        FlightNumber: seg.flightNumber,
        NumberInParty: String(partySize),
        ResBookDesigCode: seg.bookingCode ?? 'Y',
        Status: 'NN',
        OriginLocation: { LocationCode: seg.origin },
        DestinationLocation: { LocationCode: seg.destination },
        MarketingAirline: {
          Code: seg.marketingCarrier,
          FlightNumber: seg.flightNumber,
        },
      })),
    );

    const personNames = dto.passengers.map((pax, index) => ({
      NameNumber: `${index + 1}.1`,
      PassengerType: pax.type,
      GivenName: pax.firstName.toUpperCase(),
      Surname: pax.lastName.toUpperCase(),
    }));

    return {
      CreatePassengerNameRecordRQ: {
        version: '2.4.0',
        targetCity: pcc,
        TravelItineraryAddInfoRQ: {
          AgencyInfo: {
            Ticketing: {
              TicketType: '7TAW',
            },
          },
          CustomerInfo: {
            ContactNumbers: {
              ContactNumber: [
                {
                  NameNumber: '1.1',
                  Phone: leadPassenger.phone,
                  PhoneUseType: 'M',
                },
              ],
            },
            Email: [
              {
                NameNumber: '1.1',
                Address: leadPassenger.email,
                Type: 'CC',
              },
            ],
            PersonName: personNames,
          },
        },
        AirBook: {
          OriginDestinationInformation: {
            FlightSegment: flightSegments,
          },
        },
        AirPrice: [
          {
            PriceRequestInformation: {
              Retain: true,
            },
          },
        ],
        PostProcessing: {
          EndTransaction: {
            Source: {
              ReceivedFrom: 'SABRE FLIGHT API',
            },
          },
        },
      },
    };
  }

  private stripTimezoneOffset(isoDateTime: string): string {
    return isoDateTime.replace(/([+-]\d{2}:\d{2}|Z)$/, '');
  }
}
