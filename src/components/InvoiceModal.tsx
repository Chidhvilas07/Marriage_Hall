import { Printer, X } from 'lucide-react';
import { formatCurrency, formatDisplayDate } from '../lib/format';
import {
  CATERING_RATES,
  DECOR_RATES,
  HallBookingDTO,
  TIME_SLOT_LABELS,
} from '../types/booking';

interface InvoiceModalProps {
  booking: HallBookingDTO | null;
  onClose: () => void;
}

export function InvoiceModal({ booking, onClose }: InvoiceModalProps) {
  if (!booking) return null;

  const subtotal = booking.rentAmount + booking.cateringCost + booking.decorCost;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-modal-title"
    >
      <div className="bg-white border border-[#E5E1D8] rounded-xl w-full max-w-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E1D8] bg-[#FAF9F7] no-print">
          <div>
            <h2 id="invoice-modal-title" className="font-display text-xl font-semibold text-[#181816]">
              Tax Invoice & Booking Receipt
            </h2>
            <p className="text-xs text-[#5C5852]">Reference {booking.bookingRef}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-[#14532D] hover:bg-[#0F3F22] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              <span>Print Receipt</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="p-2 text-[#5C5852] hover:text-[#181816] rounded-lg hover:bg-[#EAE6DF] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-8 space-y-6 text-sm text-[#181816]">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-[#E5E1D8]">
            <div>
              <h3 className="font-display text-2xl font-semibold text-[#181816]">
                Aurelia Pavilions
              </h3>
              <p className="text-xs text-[#5C5852] mt-1">
                Heritage Banquet Estates · GSTIN 29AAACA9942L1Z8
              </p>
            </div>
            <div className="sm:text-right font-mono text-xs space-y-1">
              <div className="font-semibold text-[#181816]">{booking.bookingRef}</div>
              <div className="text-[#5C5852]">Booking ID: #{booking.bookingId}</div>
              <div className="text-[#5C5852]">Status: {booking.bookingStatus}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-6 border-b border-[#E5E1D8]">
            <div>
              <p className="text-xs font-medium text-[#5C5852] mb-1">Billed To</p>
              <p className="font-semibold text-[#181816]">{booking.customerName}</p>
              <p className="text-xs text-[#5C5852] mt-1">{booking.customerPhone}</p>
              <p className="text-xs text-[#5C5852]">{booking.customerEmail}</p>
            </div>
            <div>
              <p className="text-xs font-medium text-[#5C5852] mb-1">Event Schedule</p>
              <p className="font-semibold text-[#181816]">{booking.hallName}</p>
              <p className="text-xs text-[#5C5852] mt-1">
                {formatDisplayDate(booking.eventDate)} · {TIME_SLOT_LABELS[booking.timeSlot]}
              </p>
              <p className="text-xs text-[#5C5852] tabular-nums">
                {booking.eventType} · {booking.expectedGuests} / {booking.hallCapacity} guests
              </p>
            </div>
          </div>

          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#E5E1D8] text-xs text-[#5C5852]">
                <th className="py-2 text-left font-medium">Description</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              <tr>
                <td className="py-3">
                  <div className="font-medium text-[#181816]">Pavilion Venue Rental</div>
                  <div className="text-xs text-[#5C5852]">{booking.hallName}</div>
                </td>
                <td className="py-3 text-right font-mono tabular-nums">
                  {formatCurrency(booking.rentAmount)}
                </td>
              </tr>
              <tr>
                <td className="py-3">
                  <div className="font-medium text-[#181816]">
                    {CATERING_RATES[booking.cateringPackage]?.label}
                  </div>
                  <div className="text-xs text-[#5C5852] tabular-nums">
                    {booking.expectedGuests} guests ×{' '}
                    {formatCurrency(CATERING_RATES[booking.cateringPackage]?.perGuest ?? 0)}
                  </div>
                </td>
                <td className="py-3 text-right font-mono tabular-nums">
                  {formatCurrency(booking.cateringCost)}
                </td>
              </tr>
              <tr>
                <td className="py-3">
                  <div className="font-medium text-[#181816]">
                    {DECOR_RATES[booking.decorTier]?.label}
                  </div>
                  <div className="text-xs text-[#5C5852]">
                    {DECOR_RATES[booking.decorTier]?.summary}
                  </div>
                </td>
                <td className="py-3 text-right font-mono tabular-nums">
                  {formatCurrency(booking.decorCost)}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="border-t border-[#E5E1D8] pt-4 space-y-2 max-w-xs ml-auto">
            <div className="flex justify-between text-xs text-[#5C5852]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-xs text-[#5C5852]">
              <span>GST (18%)</span>
              <span className="font-mono tabular-nums">{formatCurrency(booking.gstAmount)}</span>
            </div>
            <div className="flex justify-between font-semibold text-base pt-2 border-t border-[#E5E1D8]">
              <span>Total Invoice</span>
              <span className="font-mono tabular-nums">{formatCurrency(booking.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-xs text-[#15803D]">
              <span>Advance Paid</span>
              <span className="font-mono tabular-nums">
                − {formatCurrency(booking.advancePaid)}
              </span>
            </div>
            <div className="flex justify-between font-semibold pt-2 border-t border-[#F0EDE6]">
              <span>Balance Due</span>
              <span className="font-mono tabular-nums text-[#B45309]">
                {formatCurrency(booking.balanceDue)}
              </span>
            </div>
          </div>

          {booking.specialRequests && (
            <div className="pt-4 border-t border-[#F0EDE6] text-xs text-[#5C5852]">
              <span className="font-semibold text-[#181816]">Special Instructions: </span>
              {booking.specialRequests}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
