import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SabreHttpService } from '../sabre/sabre-http.service.js';
import { FlightCacheService } from './cache/flight-cache.service.js';
import { RepriceFlightDto } from './dto/reprice-flight.dto.js';
import { RevalidateFlightDto } from './dto/revalidate-flight.dto.js';
import { SearchFlightsDto } from './dto/search-flights.dto.js';
import { decodeOfferToken, parseSabreBfmResponse } from './parsers/sabre-bfm.parser.js';
import type {
  FlightSearchResponse,
  NormalizedLeg,
  SabreSearchResponse,
} from './types/sabre-search-response.type.js';

@Injectable()
export class FlightsService {
  private readonly logger = new Logger(FlightsService.name);

  constructor(
    private readonly sabreHttpService: SabreHttpService,
    private readonly configService: ConfigService,
    private readonly flightCacheService: FlightCacheService,
  ) {}

  async searchFlights(dto: SearchFlightsDto): Promise<FlightSearchResponse> {
    const pcc = this.configService.get<string>('SABRE_PCC') ?? '';

    const originDestinationInformation = [
      {
        RPH: '1',
        DepartureDateTime: `${dto.departureDate}T00:00:00`,
        OriginLocation: { LocationCode: dto.origin.toUpperCase() },
        DestinationLocation: { LocationCode: dto.destination.toUpperCase() },
      },
    ];

    if (dto.returnDate) {
      originDestinationInformation.push({
        RPH: '2',
        DepartureDateTime: `${dto.returnDate}T00:00:00`,
        OriginLocation: { LocationCode: dto.destination.toUpperCase() },
        DestinationLocation: { LocationCode: dto.origin.toUpperCase() },
      });
    }

    const payload = {
      OTA_AirLowFareSearchRQ: {
        Version: '4',
        POS: {
          Source: [
            {
              PseudoCityCode: pcc,
              RequestorID: {
                Type: '1',
                ID: '1',
                CompanyName: { Code: 'TN' },
              },
            },
          ],
        },
        OriginDestinationInformation: originDestinationInformation,
        TravelPreferences: {
          TPA_Extensions: {
            DataSources: {
              ATPCO: 'Enable',
              LCC: 'Disable',
              NDC: 'Disable',
            },
          },
        },
        TravelerInfoSummary: {
          AirTravelerAvail: [
            {
              PassengerTypeQuantity: [
                {
                  Code: 'ADT',
                  Quantity: dto.passengers,
                },
              ],
            },
          ],
        },
        TPA_Extensions: {
          IntelliSellTransaction: {
            RequestType: { Name: '50ITINS' },
          },
        },
      },
    };

    const raw = await this.sabreHttpService.post<SabreSearchResponse>('/v4/offers/shop', payload);
    const searchId = randomUUID();
    const parsed = parseSabreBfmResponse(raw, searchId);
    await this.flightCacheService.saveSearchOffers(searchId, parsed.offers);
    return parsed;
  }

  async repriceFlight(dto: RepriceFlightDto): Promise<FlightSearchResponse> {
    const tokenPayload = decodeOfferToken(dto.offerToken);
    if (!tokenPayload || tokenPayload.searchId !== dto.searchId) {
      throw new BadRequestException('Invalid offerToken');
    }

    const cachedOffer = await this.flightCacheService.getOffer(
      tokenPayload.searchId,
      tokenPayload.offerId,
    );
    if (!cachedOffer) {
      throw new NotFoundException('Cached flight offer not found or expired');
    }

    const passengerCount =
      cachedOffer.passengerPricing.reduce((sum, p) => sum + p.count, 0) || 1;

    return this.executeRevalidate(cachedOffer.legs, passengerCount, dto.searchId);
  }

  async revalidateFlight(dto: RevalidateFlightDto): Promise<FlightSearchResponse> {
    const legs: NormalizedLeg[] = dto.legs.map((leg) => ({
      durationMinutes: 0,
      stops: Math.max(0, leg.segments.length - 1),
      segments: leg.segments.map((seg) => ({
        origin: seg.origin,
        destination: seg.destination,
        departureDateTime: seg.departureDateTime,
        arrivalDateTime: seg.arrivalDateTime,
        marketingCarrier: seg.marketingCarrier,
        operatingCarrier: seg.operatingCarrier ?? seg.marketingCarrier,
        flightNumber: String(seg.flightNumber),
        bookingCode: seg.bookingCode,
        durationMinutes: 0,
      })),
    }));

    return this.executeRevalidate(legs, dto.passengers, randomUUID());
  }

  private async executeRevalidate(
    legs: NormalizedLeg[],
    passengers: number,
    searchId: string,
  ): Promise<FlightSearchResponse> {
    const pcc = this.configService.get<string>('SABRE_PCC') ?? '';

    const originDestinationInformation = legs.map((leg, index) => {
      const firstSegment = leg.segments[0];
      const lastSegment = leg.segments[leg.segments.length - 1];

      return {
        RPH: String(index + 1),
        DepartureDateTime: this.stripTimezoneOffset(firstSegment.departureDateTime),
        OriginLocation: { LocationCode: firstSegment.origin.toUpperCase() },
        DestinationLocation: { LocationCode: lastSegment.destination.toUpperCase() },
        TPA_Extensions: {
          Flight: leg.segments.map((seg) => ({
            Number: Number(seg.flightNumber),
            DepartureDateTime: this.stripTimezoneOffset(seg.departureDateTime),
            ArrivalDateTime: this.stripTimezoneOffset(seg.arrivalDateTime),
            Type: 'A',
            ClassOfService: seg.bookingCode,
            OriginLocation: { LocationCode: seg.origin.toUpperCase() },
            DestinationLocation: { LocationCode: seg.destination.toUpperCase() },
            Airline: {
              Marketing: seg.marketingCarrier.toUpperCase(),
              Operating: seg.operatingCarrier.toUpperCase(),
            },
          })),
        },
      };
    });

    const payload = {
      OTA_AirLowFareSearchRQ: {
        Version: '4',
        POS: {
          Source: [
            {
              PseudoCityCode: pcc,
              RequestorID: {
                Type: '1',
                ID: '1',
                CompanyName: { Code: 'TN' },
              },
            },
          ],
        },
        OriginDestinationInformation: originDestinationInformation,
        TravelerInfoSummary: {
          AirTravelerAvail: [
            {
              PassengerTypeQuantity: [
                {
                  Code: 'ADT',
                  Quantity: passengers,
                },
              ],
            },
          ],
        },
        TPA_Extensions: {
          IntelliSellTransaction: {
            RequestType: { Name: '50ITINS' },
          },
        },
      },
    };

    const raw = await this.sabreHttpService.post<SabreSearchResponse>(
      '/v4/shop/flights/revalidate',
      payload,
    );
    const parsed = parseSabreBfmResponse(raw, searchId);
    if (parsed.count === 0) {
      this.logger.warn(
        `Sabre revalidate returned 0 offers: ${JSON.stringify(
          (raw.groupedItineraryResponse as { messages?: unknown })?.messages ?? raw,
        )}`,
      );
    }
    return parsed;
  }

  private stripTimezoneOffset(isoDateTime: string): string {
    return isoDateTime.replace(/([+-]\d{2}:\d{2}|Z)$/, '');
  }
}
