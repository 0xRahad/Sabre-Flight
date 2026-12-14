import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SabreHttpService } from '../sabre/sabre-http.service.js';
import { SearchFlightsDto } from './dto/search-flights.dto.js';
import type {
  FlightLeg,
  FlightOffer,
  FlightSearchResponse,
  FlightSegment,
  SabreLegDesc,
  SabreScheduleDesc,
  SabreSearchResponse,
} from './types/sabre-search-response.type.js';

@Injectable()
export class FlightsService {
  constructor(
    private readonly sabreHttpService: SabreHttpService,
    private readonly configService: ConfigService,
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
    return this.mapSearchResponse(raw);
  }

  private mapSearchResponse(raw: SabreSearchResponse): FlightSearchResponse {
    const grouped = raw.groupedItineraryResponse;
    if (!grouped) {
      return { count: 0, offers: [] };
    }

    const scheduleMap = new Map<number, SabreScheduleDesc>(
      (grouped.scheduleDescs ?? []).map((s) => [s.id, s]),
    );
    const legMap = new Map<number, SabreLegDesc>(
      (grouped.legDescs ?? []).map((l) => [l.id, l]),
    );

    const itineraries = grouped.itineraryGroups?.flatMap((g) => g.itineraries ?? []) ?? [];
    const offers: FlightOffer[] = itineraries.map((itin) => {
      const totalFare = itin.pricingInformation?.[0]?.fare?.totalFare;

      const legs: FlightLeg[] = itin.legs
        .map((legRef) => legMap.get(legRef.ref))
        .filter((leg): leg is SabreLegDesc => Boolean(leg))
        .map((leg) => {
          const segments: FlightSegment[] = leg.schedules
            .map((schedRef) => scheduleMap.get(schedRef.ref))
            .filter((s): s is SabreScheduleDesc => Boolean(s))
            .map((s) => ({
              origin: s.departure.airport,
              destination: s.arrival.airport,
              departureTime: s.departure.time,
              arrivalTime: s.arrival.time,
              departureTerminal: s.departure.terminal,
              arrivalTerminal: s.arrival.terminal,
              marketingCarrier: s.carrier.marketing,
              flightNumber: s.carrier.marketingFlightNumber,
              operatingCarrier: s.carrier.operating,
              durationMinutes: s.elapsedTime,
              stops: s.stopCount,
            }));

          return {
            durationMinutes: leg.elapsedTime,
            stops: Math.max(0, segments.length - 1),
            segments,
          };
        });

      return {
        id: itin.id,
        price: totalFare?.totalPrice ?? null,
        baseFare: totalFare?.baseFareAmount ?? null,
        taxes: totalFare?.totalTaxAmount ?? null,
        currency: totalFare?.currency ?? null,
        legs,
      };
    });

    return {
      count: offers.length,
      offers,
    };
  }
}
