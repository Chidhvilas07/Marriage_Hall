import {
  type BookingStatus,
  type CateringPackage,
  type DecorTier,
  EVENT_TYPES,
  type EventType,
  type TimeSlot,
  calculatePricingBreakdown,
} from '../types/booking.ts';

const VALID_STATUSES: ReadonlySet<BookingStatus> = new Set(['CONFIRMED', 'PENDING', 'CANCELLED']);
const VALID_SLOTS: ReadonlySet<TimeSlot> = new Set(['FULL_DAY', 'MORNING', 'EVENING']);
const VALID_CATERING: ReadonlySet<CateringPackage> = new Set([
  'NONE',
  'ROYAL_VEG',
  'GRAND_FEAST',
  'BESPOKE_BANQUET',
]);
const VALID_DECOR: ReadonlySet<DecorTier> = new Set([
  'CLASSIC',
  'HERITAGE_MANDAP',
  'BESPOKE_ROYAL',
]);

export interface NormalizedBookingPayload {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  hallName: string;
  eventType: EventType;
  eventDate: string;
  timeSlot: TimeSlot;
  hallCapacity: number;
  expectedGuests: number;
  rentAmount: number;
  cateringPackage: CateringPackage;
  decorTier: DecorTier;
  cateringCost: number;
  decorCost: number;
  gstAmount: number;
  totalAmount: number;
  advancePaid: number;
  balanceDue: number;
  bookingStatus: BookingStatus;
  specialRequests: string;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidIsoCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

export function slotsOverlap(slotA: TimeSlot, slotB: TimeSlot): boolean {
  if (slotA === 'FULL_DAY' || slotB === 'FULL_DAY') {
    return true;
  }
  return slotA === slotB;
}

export function validateBookingPayload(
  raw: unknown,
  options?: { hallMaxCapacity?: number | null; allowPastForCancelled?: boolean }
): { ok: true; data: NormalizedBookingPayload } | { ok: false; fieldErrors: Record<string, string>; message: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      fieldErrors: { body: 'Request body must be a valid JSON object.' },
      message: 'Invalid request payload.',
    };
  }

  const body = raw as Record<string, unknown>;
  const fieldErrors: Record<string, string> = {};

  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  if (!customerName) {
    fieldErrors.customerName = 'Customer name is required.';
  } else if (customerName.length < 2 || customerName.length > 100) {
    fieldErrors.customerName = 'Customer name must be between 2 and 100 characters.';
  } else if (!/^[\p{L}0-9 .,'&-]+$/u.test(customerName)) {
    fieldErrors.customerName = 'Customer name contains invalid characters.';
  }

  const customerPhoneRaw = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : '';
  const customerPhone = customerPhoneRaw || '+91 98000 00000';
  if (customerPhoneRaw && !/^\+?[0-9\s-]{10,18}$/.test(customerPhoneRaw)) {
    fieldErrors.customerPhone = 'Enter a valid 10–15 digit phone number.';
  }

  const customerEmailRaw = typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '';
  const customerEmail = customerEmailRaw || 'bookings@aureliapavilions.com';
  if (customerEmailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmailRaw)) {
    fieldErrors.customerEmail = 'Enter a valid email address.';
  }

  const hallName = typeof body.hallName === 'string' ? body.hallName.trim() : '';
  if (!hallName) {
    fieldErrors.hallName = 'Hall name is required.';
  } else if (hallName.length < 2 || hallName.length > 100) {
    fieldErrors.hallName = 'Hall name must be between 2 and 100 characters.';
  }

  const bookingStatusRaw =
    typeof body.bookingStatus === 'string' ? body.bookingStatus.trim().toUpperCase() : 'CONFIRMED';
  if (!VALID_STATUSES.has(bookingStatusRaw as BookingStatus)) {
    fieldErrors.bookingStatus = 'Booking status must be CONFIRMED, PENDING, or CANCELLED.';
  }
  const bookingStatus = (VALID_STATUSES.has(bookingStatusRaw as BookingStatus)
    ? bookingStatusRaw
    : 'CONFIRMED') as BookingStatus;

  const eventDate = typeof body.eventDate === 'string' ? body.eventDate.trim() : '';
  if (!eventDate) {
    fieldErrors.eventDate = 'Event date is required.';
  } else if (!isValidIsoCalendarDate(eventDate)) {
    fieldErrors.eventDate = 'Event date must be a valid YYYY-MM-DD calendar date.';
  } else {
    const today = getTodayIsoDate();
    const skipFutureCheck = options?.allowPastForCancelled && bookingStatus === 'CANCELLED';
    if (!skipFutureCheck && eventDate <= today) {
      fieldErrors.eventDate = `Event date must be a future date after ${today}.`;
    }
  }

  const timeSlotRaw =
    typeof body.timeSlot === 'string' ? body.timeSlot.trim().toUpperCase() : 'FULL_DAY';
  if (body.timeSlot !== undefined && !VALID_SLOTS.has(timeSlotRaw as TimeSlot)) {
    fieldErrors.timeSlot = 'Time slot must be FULL_DAY, MORNING, or EVENING.';
  }
  const timeSlot = (VALID_SLOTS.has(timeSlotRaw as TimeSlot) ? timeSlotRaw : 'FULL_DAY') as TimeSlot;

  const hallCapacityNum = Number(body.hallCapacity);
  if (body.hallCapacity === undefined || body.hallCapacity === null || body.hallCapacity === '') {
    fieldErrors.hallCapacity = 'Hall capacity is required.';
  } else if (!Number.isInteger(hallCapacityNum) || hallCapacityNum <= 50 || hallCapacityNum > 5000) {
    fieldErrors.hallCapacity = 'Hall capacity must be a whole number greater than 50 (up to 5,000).';
  } else if (options?.hallMaxCapacity && hallCapacityNum > options.hallMaxCapacity) {
    fieldErrors.hallCapacity = `Selected venue supports a maximum capacity of ${options.hallMaxCapacity} guests.`;
  }

  const expectedGuestsRaw =
    body.expectedGuests === undefined || body.expectedGuests === null || body.expectedGuests === ''
      ? hallCapacityNum
      : Number(body.expectedGuests);
  if (!Number.isInteger(expectedGuestsRaw) || expectedGuestsRaw < 20) {
    fieldErrors.expectedGuests = 'Expected guests must be at least 20.';
  } else if (Number.isInteger(hallCapacityNum) && expectedGuestsRaw > hallCapacityNum) {
    fieldErrors.expectedGuests = 'Expected guests cannot exceed hall capacity.';
  }

  const rentAmountNum = Number(body.rentAmount);
  if (body.rentAmount === undefined || body.rentAmount === null || body.rentAmount === '') {
    fieldErrors.rentAmount = 'Rent amount is required.';
  } else if (!Number.isFinite(rentAmountNum) || rentAmountNum <= 0 || rentAmountNum > 50000000) {
    fieldErrors.rentAmount = 'Rent amount must be greater than 0.';
  }

  const eventTypeRaw = typeof body.eventType === 'string' ? body.eventType.trim() : 'Wedding';
  const eventType = (EVENT_TYPES.includes(eventTypeRaw as EventType) ? eventTypeRaw : 'Wedding') as EventType;
  if (body.eventType !== undefined && !EVENT_TYPES.includes(eventTypeRaw as EventType)) {
    fieldErrors.eventType = `Event type must be one of: ${EVENT_TYPES.join(', ')}.`;
  }

  const cateringRaw =
    typeof body.cateringPackage === 'string' ? body.cateringPackage.trim().toUpperCase() : 'NONE';
  if (body.cateringPackage !== undefined && !VALID_CATERING.has(cateringRaw as CateringPackage)) {
    fieldErrors.cateringPackage = 'Invalid catering package selected.';
  }
  const cateringPackage = (VALID_CATERING.has(cateringRaw as CateringPackage)
    ? cateringRaw
    : 'NONE') as CateringPackage;

  const decorRaw =
    typeof body.decorTier === 'string' ? body.decorTier.trim().toUpperCase() : 'CLASSIC';
  if (body.decorTier !== undefined && !VALID_DECOR.has(decorRaw as DecorTier)) {
    fieldErrors.decorTier = 'Invalid decor tier selected.';
  }
  const decorTier = (VALID_DECOR.has(decorRaw as DecorTier) ? decorRaw : 'CLASSIC') as DecorTier;

  const advancePaidRaw =
    body.advancePaid === undefined || body.advancePaid === null || body.advancePaid === ''
      ? 0
      : Number(body.advancePaid);
  if (!Number.isFinite(advancePaidRaw) || advancePaidRaw < 0) {
    fieldErrors.advancePaid = 'Advance paid must be 0 or greater.';
  }

  const pricing = calculatePricingBreakdown({
    rentAmount: Number.isFinite(rentAmountNum) ? rentAmountNum : 0,
    expectedGuests: Number.isInteger(expectedGuestsRaw) ? expectedGuestsRaw : 0,
    cateringPackage,
    decorTier,
    advancePaid: Number.isFinite(advancePaidRaw) ? advancePaidRaw : 0,
  });

  if (Number.isFinite(advancePaidRaw) && advancePaidRaw > pricing.totalAmount && pricing.totalAmount > 0) {
    fieldErrors.advancePaid = `Advance paid (₹${advancePaidRaw.toLocaleString('en-IN')}) cannot exceed total amount (₹${pricing.totalAmount.toLocaleString('en-IN')}).`;
  }

  const specialRequests =
    typeof body.specialRequests === 'string' ? body.specialRequests.trim().slice(0, 500) : '';

  if (Object.keys(fieldErrors).length > 0) {
    const firstError = Object.values(fieldErrors)[0];
    return {
      ok: false,
      fieldErrors,
      message: firstError,
    };
  }

  return {
    ok: true,
    data: {
      customerName,
      customerPhone,
      customerEmail,
      hallName,
      eventType,
      eventDate,
      timeSlot,
      hallCapacity: hallCapacityNum,
      expectedGuests: expectedGuestsRaw,
      rentAmount: Math.round(rentAmountNum * 100) / 100,
      cateringPackage,
      decorTier,
      cateringCost: pricing.cateringCost,
      decorCost: pricing.decorCost,
      gstAmount: pricing.gstAmount,
      totalAmount: pricing.totalAmount,
      advancePaid: Math.round(advancePaidRaw * 100) / 100,
      balanceDue: pricing.balanceDue,
      bookingStatus,
      specialRequests,
    },
  };
}
