export interface SabreScheduleDesc {
  id: number;
  stopCount: number;
  elapsedTime: number;
  departure: {
    airport: string;
    time: string;
    terminal?: string;
  };
  arrival: {
    airport: string;
    time: string;
    terminal?: string;
  };
  carrier: {
    marketing: string;
    marketingFlightNumber: number;
    operating?: string;
    operatingFlightNumber?: number;
  };
}

export interface SabreLegDesc {
  id: number;
  elapsedTime: number;
  schedules: Array<{ ref: number }>;
}

export interface SabreItinerary {
  id: number;
  legs: Array<{ ref: number }>;
  pricingInformation?: Array<{
    fare?: {
      totalFare?: {
        totalPrice: number;
        totalTaxAmount: number;
        baseFareAmount: number;
        currency: string;
      };
    };
  }>;
}

export interface SabreSearchResponse {
  groupedItineraryResponse?: {
    statistics?: {
      itineraryCount?: number;
    };
    scheduleDescs?: SabreScheduleDesc[];
    legDescs?: SabreLegDesc[];
    itineraryGroups?: Array<{
      itineraries?: SabreItinerary[];
    }>;
  };
}

export interface FlightSegment {
  origin: string;
  destination: string;
  departureTime: string;
  arrivalTime: string;
  departureTerminal?: string;
  arrivalTerminal?: string;
  marketingCarrier: string;
  flightNumber: number;
  operatingCarrier?: string;
  durationMinutes: number;
  stops: number;
}

export interface FlightLeg {
  durationMinutes: number;
  stops: number;
  segments: FlightSegment[];
}

export interface FlightOffer {
  id: number;
  price: number | null;
  baseFare: number | null;
  taxes: number | null;
  currency: string | null;
  legs: FlightLeg[];
}

export interface FlightSearchResponse {
  count: number;
  offers: FlightOffer[];
}
