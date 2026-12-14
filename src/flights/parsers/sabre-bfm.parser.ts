import type {
  FlightSearchResponse,
  NormalizedFlightOffer,
  NormalizedLeg,
  NormalizedSegment,
  OfferTokenPayload,
  PassengerPricingBreakdown,
  SabreBaggageAllowanceDesc,
  SabreFareComponentDesc,
  SabreItinerary,
  SabreLegDesc,
  SabrePassengerInfo,
  SabreScheduleDesc,
  SabreSearchResponse,
  SabreTaxDesc,
  SegmentBaggage,
} from '../types/sabre-search-response.type.js';

interface SegmentMeta {
  bookingCode?: string;
  cabin?: string;
  fareBasisCode?: string;
  seatsAvailable?: number;
}

function addDays(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

function buildIsoDateTime(baseDate: string, timeWithOffset: string, adjustment = 0): string {
  const datePart = adjustment !== 0 ? addDays(baseDate, adjustment) : baseDate;
  return `${datePart}T${timeWithOffset}`;
}

function calculateMinutesDiff(startIso: string, endIso: string): number | undefined {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return undefined;
  }
  return Math.max(0, Math.round((endMs - startMs) / 60_000));
}

export function encodeOfferToken(payload: OfferTokenPayload): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeOfferToken(token: string): OfferTokenPayload | null {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf8');
    const parsed = JSON.parse(decoded) as Partial<OfferTokenPayload>;
    if (
      typeof parsed.searchId === 'string' &&
      typeof parsed.offerId === 'number' &&
      parsed.supplier === 'SABRE'
    ) {
      return parsed as OfferTokenPayload;
    }
    return null;
  } catch {
    return null;
  }
}

export function parseSabreBfmResponse(
  raw: SabreSearchResponse,
  searchId: string,
): FlightSearchResponse {
  const grouped = raw.groupedItineraryResponse;
  if (!grouped) {
    return { searchId, count: 0, offers: [] };
  }

  const scheduleMap = new Map<number, SabreScheduleDesc>(
    (grouped.scheduleDescs ?? []).map((s) => [s.id, s]),
  );
  const legMap = new Map<number, SabreLegDesc>(
    (grouped.legDescs ?? []).map((l) => [l.id, l]),
  );
  const fareComponentMap = new Map<number, SabreFareComponentDesc>(
    (grouped.fareComponentDescs ?? []).map((f) => [f.id, f]),
  );
  const baggageMap = new Map<number, SabreBaggageAllowanceDesc>(
    (grouped.baggageAllowanceDescs ?? []).map((b) => [b.id, b]),
  );
  const taxMap = new Map<number, SabreTaxDesc>(
    (grouped.taxDescs ?? []).map((t) => [t.id, t]),
  );

  const offers: NormalizedFlightOffer[] = [];

  for (const group of grouped.itineraryGroups ?? []) {
    const groupLegDates = (group.groupDescription?.legDescriptions ?? []).map(
      (d) => d.departureDate,
    );

    for (const itin of group.itineraries ?? []) {
      offers.push(
        mapItinerary(
          itin,
          searchId,
          groupLegDates,
          scheduleMap,
          legMap,
          fareComponentMap,
          baggageMap,
          taxMap,
        ),
      );
    }
  }

  return {
    searchId,
    count: offers.length,
    offers,
  };
}

function mapItinerary(
  itin: SabreItinerary,
  searchId: string,
  groupLegDates: string[],
  scheduleMap: Map<number, SabreScheduleDesc>,
  legMap: Map<number, SabreLegDesc>,
  fareComponentMap: Map<number, SabreFareComponentDesc>,
  baggageMap: Map<number, SabreBaggageAllowanceDesc>,
  _taxMap: Map<number, SabreTaxDesc>,
): NormalizedFlightOffer {
  const fare = itin.pricingInformation?.[0]?.fare;
  const totalFare = fare?.totalFare;
  const passengerInfos = (fare?.passengerInfoList ?? []).map((p) => p.passengerInfo);

  const primaryPax = passengerInfos.find((p) => p.passengerType === 'ADT') ?? passengerInfos[0];
  const segmentMetaList = extractSegmentMetaList(primaryPax, fareComponentMap);
  const baggageBySegmentIndex = extractBaggageMap(primaryPax, baggageMap);

  let globalSegmentIndex = 0;
  let minSeats: number | undefined;

  const legs: NormalizedLeg[] = itin.legs
    .map((legRef, legIdx) => ({ leg: legMap.get(legRef.ref), legIdx }))
    .filter((item): item is { leg: SabreLegDesc; legIdx: number } => Boolean(item.leg))
    .map(({ leg, legIdx }) => {
      const baseDate = leg.departureDate ?? groupLegDates[legIdx] ?? '';
      const segments: NormalizedSegment[] = [];

      for (let i = 0; i < leg.schedules.length; i++) {
        const legSched = leg.schedules[i];
        const sched = scheduleMap.get(legSched.ref);
        if (!sched) {
          globalSegmentIndex++;
          continue;
        }

        const meta = segmentMetaList[globalSegmentIndex];
        const baggage = baggageBySegmentIndex.get(globalSegmentIndex);

        if (typeof meta?.seatsAvailable === 'number') {
          minSeats =
            minSeats === undefined ? meta.seatsAvailable : Math.min(minSeats, meta.seatsAvailable);
        }

        const segDepBaseDate = baseDate
          ? addDays(baseDate, legSched.departureDateAdjustment ?? 0)
          : '';
        const departureDateTime = segDepBaseDate
          ? buildIsoDateTime(segDepBaseDate, sched.departure.time, sched.departure.dateAdjustment ?? 0)
          : sched.departure.time;
        const arrivalDateTime = segDepBaseDate
          ? buildIsoDateTime(segDepBaseDate, sched.arrival.time, sched.arrival.dateAdjustment ?? 0)
          : sched.arrival.time;

        if (segments.length > 0) {
          const prevSegment = segments[segments.length - 1];
          prevSegment.layoverMinutes =
            calculateMinutesDiff(prevSegment.arrivalDateTime, departureDateTime) ?? 0;
        }

        segments.push({
          origin: sched.departure.airport,
          destination: sched.arrival.airport,
          departureDateTime,
          arrivalDateTime,
          departureTerminal: sched.departure.terminal,
          arrivalTerminal: sched.arrival.terminal,
          marketingCarrier: sched.carrier.marketing,
          operatingCarrier: sched.carrier.operating ?? sched.carrier.marketing,
          flightNumber: String(sched.carrier.marketingFlightNumber),
          equipment: sched.carrier.equipment?.code,
          bookingCode: meta?.bookingCode,
          fareBasisCode: meta?.fareBasisCode,
          cabin: meta?.cabin,
          baggage,
          durationMinutes: sched.elapsedTime,
          layoverMinutes: 0,
        });

        globalSegmentIndex++;
      }

      return {
        durationMinutes: leg.elapsedTime,
        stops: Math.max(0, segments.length - 1),
        segments,
      };
    });

  const passengerPricing: PassengerPricingBreakdown[] = passengerInfos
    .filter((p) => Boolean(p.passengerTotalFare))
    .map((p) => ({
      passengerType: p.passengerType,
      count: p.passengerNumber,
      baseFare: p.passengerTotalFare!.baseFareAmount,
      taxes: p.passengerTotalFare!.totalTaxAmount,
      totalFare: p.passengerTotalFare!.totalFare,
      currency: p.passengerTotalFare!.currency,
    }));

  const isRefundable = passengerInfos.some((p) => p.nonRefundable === false);

  return {
    id: itin.id,
    offerToken: encodeOfferToken({ searchId, offerId: itin.id, supplier: 'SABRE' }),
    validatingCarrier: fare?.validatingCarrierCode,
    isRefundable,
    seatsRemaining: minSeats,
    price: totalFare?.totalPrice ?? null,
    baseFare: totalFare?.baseFareAmount ?? null,
    taxes: totalFare?.totalTaxAmount ?? null,
    currency: totalFare?.currency ?? null,
    passengerPricing,
    legs,
  };
}

function extractSegmentMetaList(
  pax: SabrePassengerInfo | undefined,
  fareComponentMap: Map<number, SabreFareComponentDesc>,
): SegmentMeta[] {
  if (!pax?.fareComponents) {
    return [];
  }

  const list: SegmentMeta[] = [];
  for (const fcRef of pax.fareComponents) {
    const fcDesc = fareComponentMap.get(fcRef.ref);
    for (const segWrapper of fcRef.segments ?? []) {
      const seg = segWrapper.segment;
      list.push({
        bookingCode: seg?.bookingCode,
        cabin: seg?.cabinCode ?? fcDesc?.cabinCode,
        fareBasisCode: fcDesc?.fareBasisCode,
        seatsAvailable: seg?.seatsAvailable,
      });
    }
  }
  return list;
}

function extractBaggageMap(
  pax: SabrePassengerInfo | undefined,
  baggageMap: Map<number, SabreBaggageAllowanceDesc>,
): Map<number, SegmentBaggage> {
  const result = new Map<number, SegmentBaggage>();
  if (!pax?.baggageInformation) {
    return result;
  }

  for (const bagInfo of pax.baggageInformation) {
    const allowanceRef = bagInfo.allowance?.ref;
    if (allowanceRef === undefined) {
      continue;
    }
    const desc = baggageMap.get(allowanceRef);
    if (!desc) {
      continue;
    }
    const baggage: SegmentBaggage = {
      weight: desc.weight,
      unit: desc.unit,
      pieceCount: desc.pieceCount,
    };
    for (const seg of bagInfo.segments ?? []) {
      result.set(seg.id, baggage);
    }
  }

  return result;
}
