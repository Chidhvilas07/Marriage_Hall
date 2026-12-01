import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CalendarPlus } from 'lucide-react';
import { BookingApi } from '../lib/api';
import { getTodayLocalIso } from '../lib/format';
import { HallBookingDTO, HallCatalogItem } from '../types/booking';

interface AvailabilityCalendarProps {
  halls: HallCatalogItem[];
  selectedHallFilter: string;
  onSelectHallFilter: (hallName: string) => void;
  refreshSignal: number;
  onBookSlot: (hallName: string, eventDate: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function AvailabilityCalendar({
  halls,
  selectedHallFilter,
  onSelectHallFilter,
  refreshSignal,
  onBookSlot,
}: AvailabilityCalendarProps) {
  const now = new Date();
  const [yearMonth, setYearMonth] = useState<{ year: number; month: number }>({
    year: now.getFullYear(),
    month: now.getMonth(),
  });
  const [monthBookings, setMonthBookings] = useState<HallBookingDTO[]>([]);
  const [loading, setLoading] = useState(false);

  const monthKey = `${yearMonth.year}-${String(yearMonth.month + 1).padStart(2, '0')}`;
  const todayIso = getTodayLocalIso();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    BookingApi.getMonthlyAvailability(monthKey, selectedHallFilter)
      .then((data) => {
        if (!cancelled) setMonthBookings(data);
      })
      .catch(() => {
        if (!cancelled) setMonthBookings([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [monthKey, selectedHallFilter, refreshSignal]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(yearMonth.year, yearMonth.month, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(yearMonth.year, yearMonth.month + 1, 0).getDate();

    const cells: Array<{ dateIso: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) {
      cells.push({ dateIso: null, dayNum: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateIso = `${yearMonth.year}-${String(yearMonth.month + 1).padStart(2, '0')}-${String(
        d
      ).padStart(2, '0')}`;
      cells.push({ dateIso, dayNum: d });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ dateIso: null, dayNum: null });
    }
    return cells;
  }, [yearMonth]);

  const bookingsByDate = useMemo(() => {
    const map = new Map<string, HallBookingDTO[]>();
    for (const b of monthBookings) {
      const list = map.get(b.eventDate) || [];
      list.push(b);
      map.set(b.eventDate, list);
    }
    return map;
  }, [monthBookings]);

  const monthTitle = new Date(yearMonth.year, yearMonth.month, 1).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const shiftMonth = (delta: number) => {
    const dt = new Date(yearMonth.year, yearMonth.month + delta, 1);
    setYearMonth({ year: dt.getFullYear(), month: dt.getMonth() });
  };

  return (
    <section id="availability" className="py-16 lg:py-20 border-b border-[#E5E1D8] bg-white">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#14532D] uppercase mb-2">
              Live Venue Schedule
            </p>
            <h2 className="font-display text-3xl lg:text-4xl font-semibold text-[#181816] tracking-tight">
              Monthly Availability Matrix
            </h2>
            <p className="text-sm text-[#5C5852] mt-2 max-w-xl">
              Inspect confirmed and pending reservations across pavilions. Click any future open
              date to reserve that venue directly.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter availability calendar by hall"
              value={selectedHallFilter}
              onChange={(e) => onSelectHallFilter(e.target.value)}
              className="h-10 px-3.5 text-sm bg-[#FAF9F7] border border-[#D8D3C8] rounded-lg text-[#181816] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            >
              <option value="ALL">All Pavilions</option>
              {halls.map((h) => (
                <option key={h.id} value={h.name}>
                  {h.name}
                </option>
              ))}
            </select>

            <div className="inline-flex items-center border border-[#D8D3C8] rounded-lg bg-[#FAF9F7] overflow-hidden">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="Previous month"
                className="p-2.5 text-[#181816] hover:bg-[#EAE6DF] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-medium text-[#181816] min-w-[148px] text-center whitespace-nowrap">
                {monthTitle}
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="Next month"
                className="p-2.5 text-[#181816] hover:bg-[#EAE6DF] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs text-[#5C5852] mb-4">
          <span>Confirmed: Locked slot</span>
          <span aria-hidden="true">·</span>
          <span>Pending: Awaiting deposit</span>
          <span aria-hidden="true">·</span>
          <span>Open future date: Click to book</span>
          {loading && <span className="text-[#14532D] font-medium">Refreshing schedule...</span>}
        </div>

        <div className="border border-[#E5E1D8] rounded-xl overflow-hidden bg-[#FAF9F7]">
          <div className="grid grid-cols-7 border-b border-[#E5E1D8] bg-[#F3F1EC]">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="py-2.5 px-3 text-xs font-semibold text-[#5C5852] text-center"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {calendarCells.map((cell, idx) => {
              if (!cell.dateIso || !cell.dayNum) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[96px] lg:min-h-[112px] border-b border-r border-[#E5E1D8] bg-[#F7F5F0]/60 last:border-r-0"
                  />
                );
              }

              const dayBookings = bookingsByDate.get(cell.dateIso) || [];
              const isPastOrToday = cell.dateIso <= todayIso;
              const isToday = cell.dateIso === todayIso;
              const hasFullDayLock =
                selectedHallFilter !== 'ALL' &&
                dayBookings.some((b) => b.timeSlot === 'FULL_DAY');

              const targetHall =
                selectedHallFilter !== 'ALL'
                  ? selectedHallFilter
                  : halls[0]?.name || 'Royal Darbar Grand Ballroom';

              return (
                <div
                  key={cell.dateIso}
                  className={`min-h-[96px] lg:min-h-[112px] p-2 border-b border-r border-[#E5E1D8] flex flex-col justify-between transition-colors ${
                    isPastOrToday ? 'bg-[#F3F1EC]/70 text-[#9B958C]' : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isToday
                          ? 'font-bold text-[#14532D] underline underline-offset-4'
                          : isPastOrToday
                          ? 'text-[#9B958C]'
                          : 'font-medium text-[#181816]'
                      }`}
                    >
                      {cell.dayNum}
                    </span>

                    {!isPastOrToday && !hasFullDayLock && (
                      <button
                        type="button"
                        onClick={() => onBookSlot(targetHall, cell.dateIso!)}
                        title={`Reserve on ${cell.dateIso}`}
                        className="text-[11px] font-medium text-[#14532D] hover:text-[#0F3F22] inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-[#F0FDF4] transition-colors cursor-pointer"
                      >
                        <CalendarPlus className="w-3 h-3" />
                        <span className="hidden sm:inline">Book</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-1 mt-1.5 overflow-hidden">
                    {dayBookings.slice(0, 2).map((b) => (
                      <div
                        key={b.bookingId}
                        title={`${b.hallName} · ${b.customerName} (${b.timeSlot})`}
                        className={`px-1.5 py-1 rounded text-[11px] leading-tight truncate border ${
                          b.bookingStatus === 'CONFIRMED'
                            ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]'
                            : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                        }`}
                      >
                        <span className="font-medium">
                          {selectedHallFilter === 'ALL' ? b.hallName.split(' ')[0] : b.timeSlot}
                        </span>{' '}
                        · {b.customerName}
                      </div>
                    ))}
                    {dayBookings.length > 2 && (
                      <div className="text-[10px] text-[#5C5852] pl-1">
                        +{dayBookings.length - 2} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
