import { FormEvent, useMemo, useState } from 'react';
import {
  Search,
  Download,
  Plus,
  Pencil,
  Trash2,
  Receipt,
  CreditCard,
  RotateCcw,
  AlertTriangle,
  Code2,
} from 'lucide-react';
import { ApiRequestError, BookingApi } from '../lib/api';
import {
  exportBookingsToCsv,
  formatCurrency,
  formatDisplayDate,
  getFutureDateIso,
  getTodayLocalIso,
} from '../lib/format';
import {
  BookingAnalyticsSummary,
  BookingStatus,
  HallBookingDTO,
} from '../types/booking';

interface BookingsWorkspaceProps {
  bookings: HallBookingDTO[];
  summary: BookingAnalyticsSummary | null;
  loading: boolean;
  activeReportLabel: string | null;
  activeReportEndpoint: string | null;
  onReportResults: (rows: HallBookingDTO[], label: string, endpoint: string) => void;
  onResetReport: () => void;
  onOpenCreate: () => void;
  onOpenEdit: (booking: HallBookingDTO) => void;
  onOpenInvoice: (booking: HallBookingDTO) => void;
  onOpenPayment: (booking: HallBookingDTO) => void;
  onDeleteBooking: (booking: HallBookingDTO) => Promise<void>;
  onOpenApiDocs: () => void;
}

const STATUS_STYLE: Record<BookingStatus, string> = {
  CONFIRMED: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
  PENDING: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  CANCELLED: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
};

export function BookingsWorkspace({
  bookings,
  summary,
  loading,
  activeReportLabel,
  activeReportEndpoint,
  onReportResults,
  onResetReport,
  onOpenCreate,
  onOpenEdit,
  onOpenInvoice,
  onOpenPayment,
  onDeleteBooking,
  onOpenApiDocs,
}: BookingsWorkspaceProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusTab, setStatusTab] = useState<'ALL' | BookingStatus>('ALL');

  // Report controls matching GET /api/v1/hall-bookings/reports/{dates|capacity|status}
  const [startDate, setStartDate] = useState(getTodayLocalIso());
  const [endDate, setEndDate] = useState(getFutureDateIso(60));
  const [minCapacity, setMinCapacity] = useState('300');
  const [reportStatus, setReportStatus] = useState<BookingStatus>('CONFIRMED');
  const [reportError, setReportError] = useState<string | null>(null);
  const [runningReport, setRunningReport] = useState(false);

  const [pendingDelete, setPendingDelete] = useState<HallBookingDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filteredBookings = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusTab !== 'ALL' && b.bookingStatus !== statusTab) return false;
      if (!q) return true;
      return (
        b.customerName.toLowerCase().includes(q) ||
        b.hallName.toLowerCase().includes(q) ||
        b.bookingRef.toLowerCase().includes(q) ||
        String(b.bookingId).includes(q) ||
        b.eventType.toLowerCase().includes(q)
      );
    });
  }, [bookings, searchTerm, statusTab]);

  const handleDateRangeReport = async (e: FormEvent) => {
    e.preventDefault();
    setReportError(null);
    if (!startDate || !endDate) {
      setReportError('Please select both start and end dates.');
      return;
    }
    if (startDate > endDate) {
      setReportError('Start date cannot be after end date.');
      return;
    }

    setRunningReport(true);
    try {
      const rows = await BookingApi.reportByDates(startDate, endDate);
      const params = new URLSearchParams({ start: startDate, end: endDate });
      onReportResults(
        rows,
        `Date Range: ${startDate} to ${endDate}`,
        `/api/v1/hall-bookings/reports/dates?${params.toString()}`
      );
    } catch (err) {
      setReportError(err instanceof ApiRequestError ? err.message : 'Date report failed.');
    } finally {
      setRunningReport(false);
    }
  };

  const handleCapacityReport = async (e: FormEvent) => {
    e.preventDefault();
    setReportError(null);
    const cap = Number(minCapacity);
    if (!Number.isInteger(cap) || cap < 1) {
      setReportError('Minimum capacity must be a positive whole number.');
      return;
    }

    setRunningReport(true);
    try {
      const rows = await BookingApi.reportByCapacity(cap);
      const params = new URLSearchParams({ minCapacity: String(cap) });
      onReportResults(
        rows,
        `Minimum Capacity ≥ ${cap} Guests`,
        `/api/v1/hall-bookings/reports/capacity?${params.toString()}`
      );
    } catch (err) {
      setReportError(err instanceof ApiRequestError ? err.message : 'Capacity report failed.');
    } finally {
      setRunningReport(false);
    }
  };

  const handleStatusReport = async (e: FormEvent) => {
    e.preventDefault();
    setReportError(null);
    setRunningReport(true);
    try {
      const rows = await BookingApi.reportByStatus(reportStatus);
      const params = new URLSearchParams({ status: reportStatus });
      onReportResults(
        rows,
        `Status Filter: ${reportStatus}`,
        `/api/v1/hall-bookings/reports/status?${params.toString()}`
      );
    } catch (err) {
      setReportError(err instanceof ApiRequestError ? err.message : 'Status report failed.');
    } finally {
      setRunningReport(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await onDeleteBooking(pendingDelete);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section id="bookings" className="py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-6 space-y-10">
        {/* Header Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <p className="text-xs font-medium tracking-wider text-[#14532D] uppercase mb-2">
              Operations & Audit Ledger
            </p>
            <h2 className="font-display text-3xl lg:text-4xl font-semibold text-[#181816] tracking-tight">
              Reservations & Report Console
            </h2>
            <p className="text-sm text-[#5C5852] mt-2">
              Manage active pavilion reservations, run live SQL report queries, issue invoices, and
              settle balances.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenApiDocs}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#44403C] bg-white border border-[#D8D3C8] hover:bg-[#F3F1EC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Code2 className="w-4 h-4" />
              <span>REST API Spec</span>
            </button>
            <button
              type="button"
              onClick={() => exportBookingsToCsv(filteredBookings)}
              disabled={filteredBookings.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#44403C] bg-white border border-[#D8D3C8] hover:bg-[#F3F1EC] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onOpenCreate}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#14532D] hover:bg-[#0F3F22] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Reservation</span>
            </button>
          </div>
        </div>

        {/* 4-Column KPI Strip (single hairline surface, zero nested cards) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E5E1D8] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E5E1D8]">
          <div className="p-5">
            <div className="text-xs text-[#5C5852] mb-1">Total Bookings</div>
            <div className="font-mono text-2xl font-semibold text-[#181816] tabular-nums">
              {summary?.totalBookings ?? bookings.length}
            </div>
            <div className="text-xs text-[#5C5852] mt-1 tabular-nums">
              {summary?.confirmedCount ?? 0} Confirmed · {summary?.pendingCount ?? 0} Pending
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs text-[#5C5852] mb-1">Confirmed Billing</div>
            <div className="font-mono text-2xl font-semibold text-[#181816] tabular-nums">
              {formatCurrency(summary?.confirmedRevenue ?? 0)}
            </div>
            <div className="text-xs text-[#5C5852] mt-1 tabular-nums">
              Incl. catering, decor &amp; 18% GST
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs text-[#5C5852] mb-1">Upcoming (Next 30 Days)</div>
            <div className="font-mono text-2xl font-semibold text-[#181816] tabular-nums">
              {summary?.upcomingWithin30Days ?? 0}
            </div>
            <div className="text-xs text-[#5C5852] mt-1 tabular-nums">
              Avg capacity {summary?.averageCapacity ?? 0} guests
            </div>
          </div>

          <div className="p-5">
            <div className="text-xs text-[#5C5852] mb-1">Pending Receivables</div>
            <div className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums">
              {formatCurrency(summary?.pendingReceivables ?? 0)}
            </div>
            <div className="text-xs text-[#5C5852] mt-1 tabular-nums">
              Advances: {formatCurrency(summary?.collectedAdvances ?? 0)}
            </div>
          </div>
        </div>

        {/* Report Queries Panel (Section #reports) */}
        <div id="reports" className="bg-white border border-[#E5E1D8] rounded-xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F0EDE6] pb-4">
            <div>
              <h3 className="font-display text-xl font-semibold text-[#181816]">
                Report Query Triggers
              </h3>
              <p className="text-xs text-[#5C5852] mt-0.5">
                Execute live server-side report filters by event date range, minimum hall capacity,
                or booking status.
              </p>
            </div>

            {activeReportLabel && (
              <div className="flex items-center gap-3">
                <div className="text-xs text-[#14532D] font-medium">
                  Active: {activeReportLabel}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReportError(null);
                    onResetReport();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#181816] bg-[#F3F1EC] hover:bg-[#EAE6DF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Show All</span>
                </button>
              </div>
            )}
          </div>

          {reportError && (
            <div
              role="alert"
              className="flex items-center gap-2 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{reportError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* 1. Date Range Report */}
            <form onSubmit={handleDateRangeReport} className="space-y-2.5">
              <div className="text-xs font-semibold text-[#181816]">01. Event Date Range</div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  aria-label="Report start date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-9 px-2.5 text-xs font-mono tabular-nums border border-[#D8D3C8] rounded-lg bg-[#FAF9F7] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
                <input
                  type="date"
                  aria-label="Report end date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-9 px-2.5 text-xs font-mono tabular-nums border border-[#D8D3C8] rounded-lg bg-[#FAF9F7] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                />
              </div>
              <button
                type="submit"
                disabled={runningReport}
                className="w-full h-9 px-3 text-xs font-medium text-[#181816] bg-[#F3F1EC] hover:bg-[#EAE6DF] border border-[#D8D3C8] rounded-lg transition-colors cursor-pointer"
              >
                Run Date Range Report
              </button>
            </form>

            {/* 2. Min Capacity Report */}
            <form onSubmit={handleCapacityReport} className="space-y-2.5">
              <div className="text-xs font-semibold text-[#181816]">02. Minimum Capacity</div>
              <input
                type="number"
                min={1}
                aria-label="Minimum hall capacity"
                value={minCapacity}
                onChange={(e) => setMinCapacity(e.target.value)}
                placeholder="e.g. 300"
                className="w-full h-9 px-3 text-xs font-mono tabular-nums border border-[#D8D3C8] rounded-lg bg-[#FAF9F7] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
              <button
                type="submit"
                disabled={runningReport}
                className="w-full h-9 px-3 text-xs font-medium text-[#181816] bg-[#F3F1EC] hover:bg-[#EAE6DF] border border-[#D8D3C8] rounded-lg transition-colors cursor-pointer"
              >
                Filter by Min Capacity
              </button>
            </form>

            {/* 3. Status Report */}
            <form onSubmit={handleStatusReport} className="space-y-2.5">
              <div className="text-xs font-semibold text-[#181816]">03. Booking Status</div>
              <select
                aria-label="Report booking status"
                value={reportStatus}
                onChange={(e) => setReportStatus(e.target.value as BookingStatus)}
                className="w-full h-9 px-3 text-xs border border-[#D8D3C8] rounded-lg bg-[#FAF9F7] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              >
                <option value="CONFIRMED">CONFIRMED</option>
                <option value="PENDING">PENDING</option>
                <option value="CANCELLED">CANCELLED</option>
              </select>
              <button
                type="submit"
                disabled={runningReport}
                className="w-full h-9 px-3 text-xs font-medium text-[#181816] bg-[#F3F1EC] hover:bg-[#EAE6DF] border border-[#D8D3C8] rounded-lg transition-colors cursor-pointer"
              >
                Run Status Report
              </button>
            </form>
          </div>

          {activeReportEndpoint && (
            <div className="pt-3 border-t border-[#F0EDE6] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C5852]">
              <span>
                Query executed:{' '}
                <code className="font-mono text-[#181816] bg-[#F3F1EC] px-2 py-0.5 rounded">
                  GET {activeReportEndpoint}
                </code>
              </span>
              <span className="tabular-nums">{bookings.length} matching records</span>
            </div>
          )}
        </div>

        {/* Search & Status Tabs + Data Table */}
        <div className="bg-white border border-[#E5E1D8] rounded-xl overflow-hidden">
          <div className="p-4 lg:p-5 border-b border-[#E5E1D8] flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 bg-[#F3F1EC] rounded-lg w-fit">
              {(['ALL', 'CONFIRMED', 'PENDING', 'CANCELLED'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusTab(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusTab === tab
                      ? 'bg-white text-[#181816] shadow-xs'
                      : 'text-[#5C5852] hover:text-[#181816]'
                  }`}
                >
                  {tab === 'ALL' ? 'All Bookings' : tab}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search customer, ref, hall, ID..."
                aria-label="Search bookings"
                className="w-full h-9 pl-9 pr-3 text-sm bg-[#FAF9F7] border border-[#D8D3C8] rounded-lg text-[#181816] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E1D8] bg-[#FAF9F7] text-xs font-semibold text-[#5C5852]">
                  <th className="py-3 px-4">ID / Ref</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Pavilion &amp; Event</th>
                  <th className="py-3 px-4">Event Date &amp; Slot</th>
                  <th className="py-3 px-4 text-right">Capacity</th>
                  <th className="py-3 px-4 text-right">Hall Rent</th>
                  <th className="py-3 px-4 text-right">Total / Balance</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#F0EDE6] text-sm">
                {loading ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <tr key={`skel-${idx}`}>
                      <td colSpan={9} className="py-4 px-4">
                        <div className="h-5 bg-[#F3F1EC] rounded animate-pulse w-full" />
                      </td>
                    </tr>
                  ))
                ) : filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-14 px-6 text-center">
                      <p className="text-base font-medium text-[#181816] mb-1">
                        No reservations match this view
                      </p>
                      <p className="text-xs text-[#5C5852] mb-5">
                        Clear active report filters or create a new marriage hall reservation.
                      </p>
                      <button
                        type="button"
                        onClick={onOpenCreate}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#14532D] hover:bg-[#0F3F22] rounded-lg cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Create First Reservation</span>
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((b) => (
                    <tr key={b.bookingId} className="hover:bg-[#FAF9F7] transition-colors">
                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono text-xs font-semibold text-[#181816] tabular-nums">
                          #{b.bookingId}
                        </div>
                        <div className="font-mono text-[11px] text-[#5C5852] tabular-nums">
                          {b.bookingRef}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-medium text-[#181816]">{b.customerName}</div>
                        <div className="text-xs text-[#5C5852] tabular-nums">{b.customerPhone}</div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-medium text-[#181816]">{b.hallName}</div>
                        <div className="text-xs text-[#5C5852]">{b.eventType}</div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-mono text-xs font-medium text-[#181816] tabular-nums">
                          {formatDisplayDate(b.eventDate)}
                        </div>
                        <div className="text-xs text-[#5C5852]">{b.timeSlot}</div>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right font-mono text-xs tabular-nums">
                        <div className="font-medium text-[#181816]">{b.hallCapacity}</div>
                        <div className="text-[#5C5852]">{b.expectedGuests} guests</div>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right font-mono text-xs tabular-nums font-medium text-[#181816]">
                        {formatCurrency(b.rentAmount)}
                      </td>

                      <td className="py-3.5 px-4 align-top text-right font-mono text-xs tabular-nums">
                        <div className="font-semibold text-[#181816]">
                          {formatCurrency(b.totalAmount)}
                        </div>
                        <div
                          className={
                            b.balanceDue > 0 && b.bookingStatus !== 'CANCELLED'
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                          }
                        >
                          {b.bookingStatus === 'CANCELLED'
                            ? 'Cancelled'
                            : b.balanceDue > 0
                            ? `Due ${formatCurrency(b.balanceDue)}`
                            : 'Paid in full'}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border whitespace-nowrap ${
                            STATUS_STYLE[b.bookingStatus]
                          }`}
                        >
                          {b.bookingStatus}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenInvoice(b)}
                            title="View & Print Invoice"
                            aria-label={`View invoice for ${b.customerName}`}
                            className="p-2 text-[#5C5852] hover:text-[#181816] hover:bg-[#EAE6DF] rounded-lg transition-colors cursor-pointer"
                          >
                            <Receipt className="w-4 h-4" />
                          </button>
                          {b.bookingStatus !== 'CANCELLED' && b.balanceDue > 0 && (
                            <button
                              type="button"
                              onClick={() => onOpenPayment(b)}
                              title="Record Payment"
                              aria-label={`Record payment for ${b.customerName}`}
                              className="p-2 text-[#14532D] hover:bg-[#F0FDF4] rounded-lg transition-colors cursor-pointer"
                            >
                              <CreditCard className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenEdit(b)}
                            title="Edit Booking"
                            aria-label={`Edit booking ${b.bookingRef}`}
                            className="p-2 text-[#5C5852] hover:text-[#181816] hover:bg-[#EAE6DF] rounded-lg transition-colors cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(b)}
                            title="Delete Booking"
                            aria-label={`Delete booking ${b.bookingRef}`}
                            className="p-2 text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div className="bg-white border border-[#E5E1D8] rounded-xl w-full max-w-md p-6 space-y-4">
            <h3 id="delete-confirm-title" className="font-display text-xl font-semibold text-[#181816]">
              Delete Reservation #{pendingDelete.bookingId}?
            </h3>
            <p className="text-sm text-[#5C5852] leading-relaxed">
              This will permanently remove booking{' '}
              <span className="font-mono font-semibold text-[#181816]">
                {pendingDelete.bookingRef}
              </span>{' '}
              for <span className="font-medium text-[#181816]">{pendingDelete.customerName}</span> at{' '}
              {pendingDelete.hallName} on {formatDisplayDate(pendingDelete.eventDate)}. To retain the
              record for audit history, edit the status to <span className="font-mono">CANCELLED</span>{' '}
              instead.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 text-sm font-medium text-[#44403C] border border-[#D8D3C8] rounded-lg hover:bg-[#F3F1EC] cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="px-4 py-2 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
