export interface SabreScheduleDesc {
  id: number;
  stopCount: number;
  elapsedTime: number;
  departure: {
    airport: string;
    time: string;
    terminal?: string;
    dateAdjustment?: number;
  };
  arrival: {
    airport: string;
    time: string;
    terminal?: string;
    dateAdjustment?: number;
  };
  carrier: {
    marketing: string;
    marketingFlightNumber: number;
    operating?: string;
    operatingFlightNumber?: number;
    equipment?: {
      code?: string;
    };
  };
}

export interface SabreLegDesc {
  id: number;
  departureDate?: string;
  elapsedTime: number;
  schedules: Array<{
    ref: number;
    departureDateAdjustment?: number;
  }>;
}

export interface SabreFareComponentDesc {
  id: number;
  fareBasisCode: string;
  cabinCode?: string;
}

export interface SabreBaggageAllowanceDesc {
  id: number;
  weight?: number;
  unit?: string;
  pieceCount?: number;
}

export interface SabreTaxDesc {
  id: number;
  code: string;
  amount: number;
  currency: string;
}

export interface SabrePassengerInfo {
  passengerType: string;
  passengerNumber: number;
  nonRefundable?: boolean;
  fareComponents?: Array<{
    ref: number;
    segments?: Array<{
      segment?: {
        bookingCode?: string;
        cabinCode?: string;
        seatsAvailable?: number;
      };
    }>;
  }>;
  taxes?: Array<{ ref: number }>;
  passengerTotalFare?: {
    totalFare: number;
    totalTaxAmount: number;
    baseFareAmount: number;
    currency: string;
  };
  baggageInformation?: Array<{
    segments?: Array<{ id: number }>;
    allowance?: { ref: number };
  }>;
}

export interface SabreItinerary {
  id: number;
  legs: Array<{ ref: number }>;
  pricingInformation?: Array<{
    fare?: {
      validatingCarrierCode?: string;
      totalFare?: {
        totalPrice: number;
        totalTaxAmount: number;
        baseFareAmount: number;
        currency: string;
      };
      passengerInfoList?: Array<{
        passengerInfo: SabrePassengerInfo;
      }>;
    };
  }>;
}

export interface SabreSearchResponse {
  groupedItineraryResponse?: {
    scheduleDescs?: SabreScheduleDesc[];
    legDescs?: SabreLegDesc[];
    fareComponentDescs?: SabreFareComponentDesc[];
    baggageAllowanceDescs?: SabreBaggageAllowanceDesc[];
    taxDescs?: SabreTaxDesc[];
    itineraryGroups?: Array<{
      groupDescription?: {
        legDescriptions?: Array<{
          departureDate: string;
        }>;
      };
      itineraries?: SabreItinerary[];
    }>;
  };
}

export interface OfferTokenPayload {
  searchId: string;
  offerId: number;
  supplier: 'SABRE';
}

export interface SegmentBaggage {
  weight?: number;
  unit?: string;
  pieceCount?: number;
}

export interface NormalizedSegment {
  origin: string;
  destination: string;
  departureDateTime: string;
  arrivalDateTime: string;
  departureTerminal?: string;
  arrivalTerminal?: string;
  marketingCarrier: string;
  operatingCarrier: string;
  flightNumber: string;
  equipment?: string;
  bookingCode?: string;
  fareBasisCode?: string;
  cabin?: string;
  baggage?: SegmentBaggage;
  durationMinutes: number;
  layoverMinutes?: number;
}

export interface NormalizedLeg {
  durationMinutes: number;
  stops: number;
  segments: NormalizedSegment[];
}

export interface PassengerPricingBreakdown {
  passengerType: string;
  count: number;
  baseFare: number;
  taxes: number;
  totalFare: number;
  currency: string;
}

export interface NormalizedFlightOffer {
  id: number;
  offerToken: string;
  validatingCarrier?: string;
  isRefundable: boolean;
  seatsRemaining?: number;
  price: number | null;
  baseFare: number | null;
  taxes: number | null;
  currency: string | null;
  passengerPricing: PassengerPricingBreakdown[];
  legs: NormalizedLeg[];
}

export interface FlightSearchResponse {
  searchId: string;
  count: number;
  offers: NormalizedFlightOffer[];
}
