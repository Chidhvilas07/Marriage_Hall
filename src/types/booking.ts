export type BookingStatus = 'CONFIRMED' | 'PENDING' | 'CANCELLED';

export type TimeSlot = 'FULL_DAY' | 'MORNING' | 'EVENING';

export type CateringPackage = 'NONE' | 'ROYAL_VEG' | 'GRAND_FEAST' | 'BESPOKE_BANQUET';

export type DecorTier = 'CLASSIC' | 'HERITAGE_MANDAP' | 'BESPOKE_ROYAL';

export type EventType =
  | 'Wedding'
  | 'Reception'
  | 'Engagement'
  | 'Sangeet'
  | 'Anniversary'
  | 'Corporate Gala';

export interface HallCatalogItem {
  id: number;
  name: string;
  slug: string;
  category: string;
  maxCapacity: number;
  baseRent: number;
  location: string;
  parkingSpaces: number;
  bridalSuites: number;
  airConditioned: boolean;
  imageUrl: string;
  description: string;
  amenities: string[];
}

export interface HallBookingDTO {
  bookingId: number;
  bookingRef: string;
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
  createdAt: string;
  updatedAt: string;
}

export interface CreateOrUpdateBookingInput {
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  hallName: string;
  eventType?: EventType;
  eventDate: string;
  timeSlot?: TimeSlot;
  hallCapacity: number;
  expectedGuests?: number;
  rentAmount: number;
  cateringPackage?: CateringPackage;
  decorTier?: DecorTier;
  advancePaid?: number;
  bookingStatus: BookingStatus;
  specialRequests?: string;
}

export interface ConflictInfo {
  bookingId: number;
  bookingRef: string;
  customerName: string;
  hallName: string;
  eventDate: string;
  timeSlot: TimeSlot;
  bookingStatus: BookingStatus;
}

export interface ApiErrorResponse {
  error: string;
  code: string;
  fieldErrors?: Record<string, string>;
  conflict?: ConflictInfo;
}

export interface BookingAnalyticsSummary {
  totalBookings: number;
  confirmedCount: number;
  pendingCount: number;
  cancelledCount: number;
  confirmedRevenue: number;
  pendingReceivables: number;
  collectedAdvances: number;
  averageCapacity: number;
  upcomingWithin30Days: number;
}

export const CATERING_RATES: Record<CateringPackage, { label: string; perGuest: number; summary: string }> = {
  NONE: { label: 'Venue Only (No Catering)', perGuest: 0, summary: 'Client arranges external catering' },
  ROYAL_VEG: { label: 'Royal Vegetarian Feast', perGuest: 950, summary: '4 starters, 6 mains, live chaat & desserts' },
  GRAND_FEAST: { label: 'Grand Heritage Banquet', perGuest: 1450, summary: '7 live counters, signature curries & mithai bar' },
  BESPOKE_BANQUET: { label: 'Bespoke Culinary Atelier', perGuest: 2100, summary: 'Multi-cuisine tasting menu & silver-service dining' },
};

export const DECOR_RATES: Record<DecorTier, { label: string; flatCost: number; summary: string }> = {
  CLASSIC: { label: 'Classic Floral & Drapes', flatCost: 25000, summary: 'Ivory stage draping & fresh marigold accents' },
  HERITAGE_MANDAP: { label: 'Heritage Mandap Pavilion', flatCost: 65000, summary: 'Architectural floral mandap & chandelier uplighting' },
  BESPOKE_ROYAL: { label: 'Bespoke Royal Botanical', flatCost: 135000, summary: 'Custom floral ceiling installations & candle aisle' },
};

export const TIME_SLOT_LABELS: Record<TimeSlot, string> = {
  FULL_DAY: 'Full Day (08:00 – 23:30)',
  MORNING: 'Morning Muhurtham (06:00 – 14:30)',
  EVENING: 'Evening Reception (16:00 – 23:30)',
};

export const EVENT_TYPES: EventType[] = [
  'Wedding',
  'Reception',
  'Engagement',
  'Sangeet',
  'Anniversary',
  'Corporate Gala',
];

export const GST_RATE = 0.18;

export function calculatePricingBreakdown(params: {
  rentAmount: number;
  expectedGuests: number;
  cateringPackage: CateringPackage;
  decorTier: DecorTier;
  advancePaid: number;
}): {
  cateringCost: number;
  decorCost: number;
  subtotal: number;
  gstAmount: number;
  totalAmount: number;
  balanceDue: number;
} {
  const rent = Math.max(0, Number(params.rentAmount) || 0);
  const guests = Math.max(0, Math.floor(Number(params.expectedGuests) || 0));
  const cateringRate = CATERING_RATES[params.cateringPackage]?.perGuest ?? 0;
  const decorCost = DECOR_RATES[params.decorTier]?.flatCost ?? 0;
  const cateringCost = guests * cateringRate;
  const subtotal = rent + cateringCost + decorCost;
  const gstAmount = Math.round(subtotal * GST_RATE);
  const totalAmount = Math.round(subtotal + gstAmount);
  const advance = Math.max(0, Number(params.advancePaid) || 0);
  const balanceDue = Math.max(0, totalAmount - advance);

  return {
    cateringCost,
    decorCost,
    subtotal,
    gstAmount,
    totalAmount,
    balanceDue,
  };
}
