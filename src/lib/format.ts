import {
  BookingStatus,
  CateringPackage,
  DecorTier,
  HallBookingDTO,
  TimeSlot,
  calculatePricingBreakdown,
} from '../types/booking';

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getTomorrowIsoDate(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayLocalIso(): string {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getFutureDateIso(daysAhead: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysAhead);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export interface ClientFormValues {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  hallName: string;
  eventType: string;
  eventDate: string;
  timeSlot: TimeSlot;
  hallCapacity: string;
  expectedGuests: string;
  rentAmount: string;
  cateringPackage: CateringPackage;
  decorTier: DecorTier;
  advancePaid: string;
  bookingStatus: BookingStatus;
  specialRequests: string;
}

export function validateBookingClient(
  values: ClientFormValues,
  options?: { hallMaxCapacity?: number | null; isEditCancelled?: boolean }
): Record<string, string> {
  const errors: Record<string, string> = {};

  const name = values.customerName.trim();
  if (!name) {
    errors.customerName = 'Customer name is required.';
  } else if (name.length < 2 || name.length > 100) {
    errors.customerName = 'Name must be between 2 and 100 characters.';
  } else if (!/^[\p{L}0-9 .,'&-]+$/u.test(name)) {
    errors.customerName = 'Contains unsupported special characters.';
  }

  const phone = values.customerPhone.trim();
  if (!phone) {
    errors.customerPhone = 'Contact phone number is required.';
  } else if (!/^\+?[0-9\s-]{10,18}$/.test(phone)) {
    errors.customerPhone = 'Enter a valid 10–15 digit phone number.';
  }

  const email = values.customerEmail.trim();
  if (!email) {
    errors.customerEmail = 'Email address is required for booking confirmation.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.customerEmail = 'Enter a valid email address.';
  }

  const hall = values.hallName.trim();
  if (!hall) {
    errors.hallName = 'Please select or enter a marriage hall.';
  }

  const today = getTodayLocalIso();
  if (!values.eventDate) {
    errors.eventDate = 'Event date is required.';
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(values.eventDate)) {
    errors.eventDate = 'Invalid date format.';
  } else if (values.bookingStatus !== 'CANCELLED' && values.eventDate <= today) {
    errors.eventDate = `Event date must be a future date after ${today}.`;
  } else if (!options?.isEditCancelled && values.eventDate <= today && values.bookingStatus !== 'CANCELLED') {
    errors.eventDate = `Event date must be after ${today}.`;
  }

  const cap = Number(values.hallCapacity);
  if (!values.hallCapacity || !Number.isInteger(cap) || cap <= 50 || cap > 5000) {
    errors.hallCapacity = 'Hall capacity must be a whole number greater than 50.';
  } else if (options?.hallMaxCapacity && cap > options.hallMaxCapacity) {
    errors.hallCapacity = `Exceeds ${hall} maximum capacity of ${options.hallMaxCapacity} guests.`;
  }

  const guests = Number(values.expectedGuests);
  if (!values.expectedGuests || !Number.isInteger(guests) || guests < 20) {
    errors.expectedGuests = 'Expected guests must be at least 20.';
  } else if (Number.isInteger(cap) && guests > cap) {
    errors.expectedGuests = 'Expected guests cannot exceed hall capacity.';
  }

  const rent = Number(values.rentAmount);
  if (!values.rentAmount || !Number.isFinite(rent) || rent <= 0) {
    errors.rentAmount = 'Rent amount must be greater than ₹0.';
  }

  const advance = Number(values.advancePaid || '0');
  if (!Number.isFinite(advance) || advance < 0) {
    errors.advancePaid = 'Advance paid cannot be negative.';
  } else {
    const pricing = calculatePricingBreakdown({
      rentAmount: Number.isFinite(rent) ? rent : 0,
      expectedGuests: Number.isInteger(guests) ? guests : 0,
      cateringPackage: values.cateringPackage,
      decorTier: values.decorTier,
      advancePaid: advance,
    });
    if (pricing.totalAmount > 0 && advance > pricing.totalAmount) {
      errors.advancePaid = `Advance cannot exceed total payable (${formatCurrency(pricing.totalAmount)}).`;
    }
  }

  return errors;
}

export function exportBookingsToCsv(bookings: HallBookingDTO[], filenamePrefix = 'hall-bookings'): void {
  const headers = [
    'BookingID',
    'BookingRef',
    'CustomerName',
    'Phone',
    'Email',
    'HallName',
    'EventType',
    'EventDate',
    'TimeSlot',
    'HallCapacity',
    'ExpectedGuests',
    'RentAmount',
    'CateringPackage',
    'DecorTier',
    'GSTAmount',
    'TotalAmount',
    'AdvancePaid',
    'BalanceDue',
    'BookingStatus',
  ];

  const escapeCsv = (val: unknown): string => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = bookings.map((b) =>
    [
      b.bookingId,
      b.bookingRef,
      b.customerName,
      b.customerPhone,
      b.customerEmail,
      b.hallName,
      b.eventType,
      b.eventDate,
      b.timeSlot,
      b.hallCapacity,
      b.expectedGuests,
      b.rentAmount,
      b.cateringPackage,
      b.decorTier,
      b.gstAmount,
      b.totalAmount,
      b.advancePaid,
      b.balanceDue,
      b.bookingStatus,
    ]
      .map(escapeCsv)
      .join(',')
  );

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${filenamePrefix}-${getTodayLocalIso()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
