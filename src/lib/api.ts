import {
  ApiErrorResponse,
  BookingAnalyticsSummary,
  BookingStatus,
  ConflictInfo,
  CreateOrUpdateBookingInput,
  HallBookingDTO,
  HallCatalogItem,
  TimeSlot,
} from '../types/booking';

export class ApiRequestError extends Error {
  status: number;
  code: string;
  fieldErrors?: Record<string, string>;
  conflict?: ConflictInfo;

  constructor(status: number, payload: ApiErrorResponse) {
    super(payload.error || 'Request failed');
    this.status = status;
    this.code = payload.code || 'API_ERROR';
    this.fieldErrors = payload.fieldErrors;
    this.conflict = payload.conflict;
  }
}

async function parseResponse<T>(res: Response): Promise<T> {
  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const errPayload: ApiErrorResponse =
      data && typeof data === 'object'
        ? (data as ApiErrorResponse)
        : { error: `HTTP ${res.status} error`, code: 'HTTP_ERROR' };
    throw new ApiRequestError(res.status, errPayload);
  }

  return data as T;
}

export const BookingApi = {
  async listHalls(): Promise<HallCatalogItem[]> {
    const res = await fetch('/api/v1/halls');
    return parseResponse<HallCatalogItem[]>(res);
  },

  async listBookings(): Promise<HallBookingDTO[]> {
    const res = await fetch('/api/v1/hall-bookings');
    return parseResponse<HallBookingDTO[]>(res);
  },

  async getBookingById(id: number): Promise<HallBookingDTO> {
    const res = await fetch(`/api/v1/hall-bookings/${id}`);
    return parseResponse<HallBookingDTO>(res);
  },

  async createBooking(payload: CreateOrUpdateBookingInput): Promise<HallBookingDTO> {
    const res = await fetch('/api/v1/hall-bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseResponse<HallBookingDTO>(res);
  },

  async updateBooking(id: number, payload: CreateOrUpdateBookingInput): Promise<HallBookingDTO> {
    const res = await fetch(`/api/v1/hall-bookings/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseResponse<HallBookingDTO>(res);
  },

  async deleteBooking(id: number): Promise<void> {
    const res = await fetch(`/api/v1/hall-bookings/${id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      await parseResponse<void>(res);
    }
  },

  async recordPayment(id: number, amount: number): Promise<HallBookingDTO> {
    const res = await fetch(`/api/v1/hall-bookings/${id}/payment`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    });
    return parseResponse<HallBookingDTO>(res);
  },

  async reportByDates(start: string, end: string): Promise<HallBookingDTO[]> {
    const params = new URLSearchParams({ start, end });
    const res = await fetch(`/api/v1/hall-bookings/reports/dates?${params.toString()}`);
    return parseResponse<HallBookingDTO[]>(res);
  },

  async reportByCapacity(minCapacity: number): Promise<HallBookingDTO[]> {
    const params = new URLSearchParams({ minCapacity: String(minCapacity) });
    const res = await fetch(`/api/v1/hall-bookings/reports/capacity?${params.toString()}`);
    return parseResponse<HallBookingDTO[]>(res);
  },

  async reportByStatus(status: BookingStatus): Promise<HallBookingDTO[]> {
    const params = new URLSearchParams({ status });
    const res = await fetch(`/api/v1/hall-bookings/reports/status?${params.toString()}`);
    return parseResponse<HallBookingDTO[]>(res);
  },

  async checkConflict(params: {
    hallName: string;
    eventDate: string;
    timeSlot: TimeSlot;
    excludeId?: number;
  }): Promise<{ available: boolean; conflict: ConflictInfo | null }> {
    const search = new URLSearchParams({
      hallName: params.hallName,
      eventDate: params.eventDate,
      timeSlot: params.timeSlot,
    });
    if (params.excludeId) {
      search.set('excludeId', String(params.excludeId));
    }
    const res = await fetch(`/api/v1/hall-bookings/check-conflict?${search.toString()}`);
    return parseResponse<{ available: boolean; conflict: ConflictInfo | null }>(res);
  },

  async getMonthlyAvailability(month: string, hallName?: string): Promise<HallBookingDTO[]> {
    const search = new URLSearchParams({ month });
    if (hallName && hallName !== 'ALL') {
      search.set('hallName', hallName);
    }
    const res = await fetch(`/api/v1/hall-bookings/availability?${search.toString()}`);
    return parseResponse<HallBookingDTO[]>(res);
  },

  async getAnalyticsSummary(): Promise<BookingAnalyticsSummary> {
    const res = await fetch('/api/v1/hall-bookings/analytics/summary');
    return parseResponse<BookingAnalyticsSummary>(res);
  },
};
