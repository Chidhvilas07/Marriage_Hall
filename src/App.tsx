import { FormEvent, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, CalendarCheck, ArrowRight, X } from 'lucide-react';
import { ApiRequestError, BookingApi } from './lib/api';
import { formatCurrency, getFutureDateIso, getTomorrowIsoDate } from './lib/format';
import {
  BookingAnalyticsSummary,
  HallBookingDTO,
  HallCatalogItem,
  TIME_SLOT_LABELS,
  TimeSlot,
} from './types/booking';
import { VenueCollection } from './components/VenueCollection';
import { AvailabilityCalendar } from './components/AvailabilityCalendar';
import { BookingsWorkspace } from './components/BookingsWorkspace';
import { BookingModal } from './components/BookingModal';
import { InvoiceModal } from './components/InvoiceModal';
import { PaymentModal } from './components/PaymentModal';
import { ApiDocsModal } from './components/ApiDocsModal';

const HERO_IMAGE_PATH = '/src/assets/images/hero_grand_pavilion_1796103473345.jpg';

export default function App() {
  const [halls, setHalls] = useState<HallCatalogItem[]>([]);
  const [bookings, setBookings] = useState<HallBookingDTO[]>([]);
  const [summary, setSummary] = useState<BookingAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshSignal, setRefreshSignal] = useState(0);

  // Active report filter state
  const [activeReportLabel, setActiveReportLabel] = useState<string | null>(null);
  const [activeReportEndpoint, setActiveReportEndpoint] = useState<string | null>(null);

  // Calendar hall filter
  const [calendarHallFilter, setCalendarHallFilter] = useState<string>('ALL');

  // Hero Quick Availability Checker state
  const [quickHall, setQuickHall] = useState('Royal Darbar Grand Ballroom');
  const [quickDate, setQuickDate] = useState(getFutureDateIso(12));
  const [quickSlot, setQuickSlot] = useState<TimeSlot>('FULL_DAY');
  const [quickResult, setQuickResult] = useState<{
    checked: boolean;
    available: boolean;
    message: string;
  } | null>(null);
  const [checkingQuick, setCheckingQuick] = useState(false);

  // Modals state
  const [bookingModalState, setBookingModalState] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    initialBooking: HallBookingDTO | null;
    prefillHallName?: string;
    prefillDate?: string;
  }>({
    isOpen: false,
    mode: 'create',
    initialBooking: null,
  });
  const [invoiceBooking, setInvoiceBooking] = useState<HallBookingDTO | null>(null);
  const [paymentBooking, setPaymentBooking] = useState<HallBookingDTO | null>(null);
  const [apiDocsOpen, setApiDocsOpen] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Notification banner
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 5000);
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [hallsData, bookingsData, summaryData] = await Promise.all([
        BookingApi.listHalls(),
        BookingApi.listBookings(),
        BookingApi.getAnalyticsSummary(),
      ]);
      setHalls(hallsData);
      setBookings(bookingsData);
      setSummary(summaryData);
      if (hallsData.length > 0 && !hallsData.some((h) => h.name === quickHall)) {
        setQuickHall(hallsData[0].name);
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof ApiRequestError ? err.message : 'Failed to load bookings from server.'
      );
    } finally {
      setLoading(false);
    }
  }, [quickHall, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const refreshSummaryAndCalendar = async () => {
    setRefreshSignal((s) => s + 1);
    try {
      const sum = await BookingApi.getAnalyticsSummary();
      setSummary(sum);
    } catch {
      // Non-blocking refresh
    }
  };

  const handleQuickCheck = async (e: FormEvent) => {
    e.preventDefault();
    setQuickResult(null);
    if (!quickHall || !quickDate) {
      setQuickResult({
        checked: true,
        available: false,
        message: 'Select both a pavilion and a future date to check availability.',
      });
      return;
    }

    setCheckingQuick(true);
    try {
      const res = await BookingApi.checkConflict({
        hallName: quickHall,
        eventDate: quickDate,
        timeSlot: quickSlot,
      });

      if (res.available) {
        setQuickResult({
          checked: true,
          available: true,
          message: `${quickHall} is available on ${quickDate} (${quickSlot}).`,
        });
      } else if (res.conflict) {
        setQuickResult({
          checked: true,
          available: false,
          message: `Booked: ${res.conflict.bookingRef} (${res.conflict.customerName}, ${res.conflict.timeSlot}) holds this date.`,
        });
      }
    } catch (err) {
      setQuickResult({
        checked: true,
        available: false,
        message: err instanceof ApiRequestError ? err.message : 'Availability check failed.',
      });
    } finally {
      setCheckingQuick(false);
    }
  };

  const handleBookingSaved = async (saved: HallBookingDTO, action: 'create' | 'edit') => {
    setBookingModalState((prev) => ({ ...prev, isOpen: false }));
    setActiveReportLabel(null);
    setActiveReportEndpoint(null);
    await loadData();
    setRefreshSignal((s) => s + 1);
    showToast(
      'success',
      action === 'create'
        ? `Reservation ${saved.bookingRef} confirmed for ${saved.customerName}.`
        : `Reservation ${saved.bookingRef} updated.`
    );
  };

  const handleDeleteBooking = async (booking: HallBookingDTO) => {
    try {
      await BookingApi.deleteBooking(booking.bookingId);
      setBookings((prev) => prev.filter((item) => item.bookingId !== booking.bookingId));
      await refreshSummaryAndCalendar();
      showToast('success', `Booking ${booking.bookingRef} deleted.`);
    } catch (err) {
      showToast(
        'error',
        err instanceof ApiRequestError ? err.message : 'Failed to delete booking.'
      );
    }
  };

  const handlePaymentApplied = async (updated: HallBookingDTO) => {
    setPaymentBooking(null);
    setBookings((prev) =>
      prev.map((b) => (b.bookingId === updated.bookingId ? updated : b))
    );
    await refreshSummaryAndCalendar();
    showToast(
      'success',
      `Payment recorded for ${updated.bookingRef}. Remaining balance: ${formatCurrency(
        updated.balanceDue
      )}.`
    );
  };

  const openCreateModal = (prefillHallName?: string, prefillDate?: string) => {
    setBookingModalState({
      isOpen: true,
      mode: 'create',
      initialBooking: null,
      prefillHallName,
      prefillDate,
    });
  };

  const openEditModal = (booking: HallBookingDTO) => {
    setBookingModalState({
      isOpen: true,
      mode: 'edit',
      initialBooking: booking,
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#181816]">
      {/* Top Bar: Strict 3-Zone Contract */}
      <header className="sticky top-0 z-40 bg-[#FAF9F7]/95 backdrop-blur-xs border-b border-[#E5E1D8] no-print">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-xl font-semibold tracking-tight text-[#181816] whitespace-nowrap shrink-0"
          >
            Aurelia Pavilions
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5852]">
            <a
              href="#venues"
              className="hover:text-[#181816] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Venues
            </a>
            <a
              href="#availability"
              className="hover:text-[#181816] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Availability
            </a>
            <a
              href="#bookings"
              className="hover:text-[#181816] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Bookings
            </a>
            <a
              href="#reports"
              className="hover:text-[#181816] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Reports
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="px-4 py-2 text-sm font-medium text-white bg-[#14532D] hover:bg-[#0F3F22] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reserve a Hall
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-md no-print">
          <div
            role="status"
            className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm shadow-sm ${
              toast.type === 'success'
                ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="p-1 rounded hover:bg-black/5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <main id="top" className="flex-1 no-print">
        {/* Hero Split Section */}
        <section className="border-b border-[#E5E1D8] bg-white">
          <div className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-center space-y-6">
                <div className="text-xs font-medium tracking-wider text-[#14532D] uppercase">
                  Bengaluru &amp; Mysuru Heritage Estates
                </div>

                <h1 className="font-display text-4xl lg:text-[52px] font-semibold leading-[1.08] tracking-tight text-[#181816] text-balance">
                  Architectural marriage halls with zero-conflict booking
                </h1>

                <p className="text-base text-[#5C5852] leading-relaxed max-w-lg">
                  Browse four private banquet pavilions, verify live date and slot availability,
                  calculate catering and mandap packages with GST, and manage every client
                  reservation in one ledger.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => openCreateModal()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#14532D] hover:bg-[#0F3F22] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Book a Pavilion</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#bookings"
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#181816] border border-[#D8D3C8] hover:bg-[#F3F1EC] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Open Booking Ledger
                  </a>
                </div>

                <div className="pt-4 border-t border-[#F0EDE6] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#5C5852]">
                  <span className="tabular-nums">4 Curated Venues</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">180 – 850 Guest Capacity</span>
                  <span aria-hidden="true">·</span>
                  <span>Live Double-Booking Guard</span>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="aspect-[16/9] lg:h-full rounded-xl overflow-hidden bg-[#EAE6DF] border border-[#E5E1D8]">
                  {heroImgFailed ? (
                    <div className="w-full h-full flex items-center justify-center p-8 text-center">
                      <span className="font-display text-2xl text-[#181816]">
                        Aurelia Grand Heritage Pavilion
                      </span>
                    </div>
                  ) : (
                    <img
                      src={HERO_IMAGE_PATH}
                      alt="Grand marriage hall pavilion illuminated at twilight"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Full-Width Instant Date & Conflict Checker Strip */}
            <form
              onSubmit={handleQuickCheck}
              className="mt-10 bg-[#FAF9F7] border border-[#E5E1D8] rounded-xl p-5"
            >
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                    Select Pavilion
                  </label>
                  <select
                    value={quickHall}
                    onChange={(e) => {
                      setQuickHall(e.target.value);
                      setQuickResult(null);
                    }}
                    className="w-full h-10 px-3 text-sm bg-white border border-[#D8D3C8] rounded-lg text-[#181816] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  >
                    {halls.map((h) => (
                      <option key={h.id} value={h.name}>
                        {h.name} ({h.maxCapacity} max)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                    Target Event Date
                  </label>
                  <input
                    type="date"
                    min={getTomorrowIsoDate()}
                    value={quickDate}
                    onChange={(e) => {
                      setQuickDate(e.target.value);
                      setQuickResult(null);
                    }}
                    className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-[#D8D3C8] rounded-lg text-[#181816] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                    Session Slot
                  </label>
                  <select
                    value={quickSlot}
                    onChange={(e) => {
                      setQuickSlot(e.target.value as TimeSlot);
                      setQuickResult(null);
                    }}
                    className="w-full h-10 px-3 text-sm bg-white border border-[#D8D3C8] rounded-lg text-[#181816] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                  >
                    {(Object.keys(TIME_SLOT_LABELS) as TimeSlot[]).map((slot) => (
                      <option key={slot} value={slot}>
                        {TIME_SLOT_LABELS[slot]}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={checkingQuick}
                  className="h-10 px-5 text-sm font-medium text-white bg-[#181816] hover:bg-[#2F2E2B] rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
                >
                  <CalendarCheck className="w-4 h-4" />
                  <span>{checkingQuick ? 'Checking...' : 'Check Availability'}</span>
                </button>
              </div>

              {quickResult && quickResult.checked && (
                <div
                  className={`mt-4 pt-3 border-t border-[#E5E1D8] flex flex-wrap items-center justify-between gap-3 text-xs ${
                    quickResult.available ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-medium">
                    {quickResult.available ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{quickResult.message}</span>
                  </div>
                  {quickResult.available && (
                    <button
                      type="button"
                      onClick={() => openCreateModal(quickHall, quickDate)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[#14532D] hover:bg-[#0F3F22] rounded-md cursor-pointer"
                    >
                      Proceed to Book This Date
                    </button>
                  )}
                </div>
              )}
            </form>
          </div>
        </section>

        {/* Venue Collection */}
        <VenueCollection
          halls={halls}
          onBookHall={(hall) => openCreateModal(hall.name)}
          onCheckAvailability={(hallName) => {
            setCalendarHallFilter(hallName);
            document.getElementById('availability')?.scrollIntoView({ behavior: 'smooth' });
          }}
        />

        {/* Interactive Monthly Availability Calendar */}
        <AvailabilityCalendar
          halls={halls}
          selectedHallFilter={calendarHallFilter}
          onSelectHallFilter={setCalendarHallFilter}
          refreshSignal={refreshSignal}
          onBookSlot={(hallName, dateIso) => openCreateModal(hallName, dateIso)}
        />

        {/* Bookings Management & Reports Workspace */}
        <BookingsWorkspace
          bookings={bookings}
          summary={summary}
          loading={loading}
          activeReportLabel={activeReportLabel}
          activeReportEndpoint={activeReportEndpoint}
          onReportResults={(rows, label, endpoint) => {
            setBookings(rows);
            setActiveReportLabel(label);
            setActiveReportEndpoint(endpoint);
          }}
          onResetReport={() => {
            setActiveReportLabel(null);
            setActiveReportEndpoint(null);
            loadData();
          }}
          onOpenCreate={() => openCreateModal()}
          onOpenEdit={openEditModal}
          onOpenInvoice={(b) => setInvoiceBooking(b)}
          onOpenPayment={(b) => setPaymentBooking(b)}
          onDeleteBooking={handleDeleteBooking}
          onOpenApiDocs={() => setApiDocsOpen(true)}
        />
      </main>

      {/* Quiet Footer */}
      <footer className="bg-white border-t border-[#E5E1D8] py-10 no-print">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 text-xs text-[#5C5852]">
          <div>
            <span className="font-display text-base font-semibold text-[#181816]">
              Aurelia Pavilions
            </span>
            <p className="mt-1">
              Marriage Hall Booking Management · Concierge Desk: +91 80 4120 8800 ·
              bookings@aureliapavilions.com
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <a href="#venues" className="hover:text-[#181816]">
              Venues
            </a>
            <a href="#availability" className="hover:text-[#181816]">
              Schedule
            </a>
            <a href="#bookings" className="hover:text-[#181816]">
              Ledger
            </a>
            <button
              type="button"
              onClick={() => setApiDocsOpen(true)}
              className="hover:text-[#181816] cursor-pointer"
            >
              REST API Reference
            </button>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <BookingModal
        isOpen={bookingModalState.isOpen}
        mode={bookingModalState.mode}
        initialBooking={bookingModalState.initialBooking}
        prefillHallName={bookingModalState.prefillHallName}
        prefillDate={bookingModalState.prefillDate}
        halls={halls}
        onClose={() => setBookingModalState((prev) => ({ ...prev, isOpen: false }))}
        onSuccess={handleBookingSaved}
      />

      <InvoiceModal booking={invoiceBooking} onClose={() => setInvoiceBooking(null)} />

      <PaymentModal
        booking={paymentBooking}
        onClose={() => setPaymentBooking(null)}
        onSuccess={handlePaymentApplied}
      />

      <ApiDocsModal isOpen={apiDocsOpen} onClose={() => setApiDocsOpen(false)} />
    </div>
  );
}
