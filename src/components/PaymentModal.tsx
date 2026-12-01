import { FormEvent, useEffect, useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { ApiRequestError, BookingApi } from '../lib/api';
import { formatCurrency } from '../lib/format';
import { HallBookingDTO } from '../types/booking';

interface PaymentModalProps {
  booking: HallBookingDTO | null;
  onClose: () => void;
  onSuccess: (updated: HallBookingDTO) => void;
}

export function PaymentModal({ booking, onClose, onSuccess }: PaymentModalProps) {
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (booking) {
      setAmount(String(booking.balanceDue));
      setError(null);
    }
  }, [booking]);

  if (!booking) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const val = Number(amount);

    if (!Number.isFinite(val) || val <= 0) {
      setError('Payment amount must be greater than ₹0.');
      return;
    }
    if (val > booking.balanceDue) {
      setError(`Payment cannot exceed remaining balance (${formatCurrency(booking.balanceDue)}).`);
      return;
    }

    setSubmitting(true);
    try {
      const updated = await BookingApi.recordPayment(booking.bookingId, val);
      onSuccess(updated);
    } catch (err) {
      setError(
        err instanceof ApiRequestError ? err.message : 'Could not record payment. Try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="bg-white border border-[#E5E1D8] rounded-xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E5E1D8]">
          <div>
            <h2 id="payment-modal-title" className="font-display text-xl font-semibold text-[#181816]">
              Record Payment
            </h2>
            <p className="text-xs text-[#5C5852]">
              {booking.bookingRef} · {booking.customerName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment dialog"
            className="p-2 text-[#5C5852] hover:text-[#181816] rounded-lg hover:bg-[#F3F1EC] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="p-4 rounded-lg bg-[#FAF9F7] border border-[#E5E1D8] space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#5C5852]">Total Invoice</span>
              <span className="font-mono tabular-nums font-medium">
                {formatCurrency(booking.totalAmount)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#5C5852]">Advance Received</span>
              <span className="font-mono tabular-nums text-[#15803D]">
                {formatCurrency(booking.advancePaid)}
              </span>
            </div>
            <div className="flex justify-between pt-2 border-t border-[#E5E1D8] text-sm font-semibold">
              <span>Remaining Balance</span>
              <span className="font-mono tabular-nums text-[#B45309]">
                {formatCurrency(booking.balanceDue)}
              </span>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#44403C] mb-1">
              Payment Amount (₹)
            </label>
            <input
              type="number"
              min={1}
              max={booking.balanceDue}
              step="100"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-[#D8D3C8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#14532D]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#44403C] border border-[#D8D3C8] rounded-lg hover:bg-[#F3F1EC] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-[#14532D] hover:bg-[#0F3F22] rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Recording...' : 'Apply Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
