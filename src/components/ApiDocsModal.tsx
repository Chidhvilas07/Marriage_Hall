import { X } from 'lucide-react';

interface ApiDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ENDPOINTS = [
  { method: 'POST', path: '/api/v1/hall-bookings', status: '201 / 400 / 409', desc: 'Create reservation with future-date, capacity (>50), rent (>0), and conflict checks' },
  { method: 'GET', path: '/api/v1/hall-bookings', status: '200', desc: 'List all marriage hall reservations ordered by event date' },
  { method: 'GET', path: '/api/v1/hall-bookings/{id}', status: '200 / 404', desc: 'Fetch single reservation by numeric BookingID' },
  { method: 'PUT', path: '/api/v1/hall-bookings/{id}', status: '200 / 400 / 404 / 409', desc: 'Update reservation with full validation & double-booking check' },
  { method: 'DELETE', path: '/api/v1/hall-bookings/{id}', status: '204 / 404', desc: 'Delete reservation cleanly (returns 204 No Content)' },
  { method: 'GET', path: '/api/v1/hall-bookings/reports/dates?start=&end=', status: '200 / 400', desc: 'Filter bookings within inclusive YYYY-MM-DD event date range' },
  { method: 'GET', path: '/api/v1/hall-bookings/reports/capacity?minCapacity=', status: '200 / 400', desc: 'Filter bookings with HallCapacity greater than or equal to threshold' },
  { method: 'GET', path: '/api/v1/hall-bookings/reports/status?status=', status: '200 / 400', desc: 'Filter bookings by status (CONFIRMED, PENDING, CANCELLED)' },
  { method: 'GET', path: '/api/v1/hall-bookings/check-conflict', status: '200 / 400', desc: 'Live hall + date + timeSlot conflict check' },
  { method: 'PATCH', path: '/api/v1/hall-bookings/{id}/payment', status: '200 / 400 / 404', desc: 'Apply installment payment and recalculate balance due' },
];

export function ApiDocsModal({ isOpen, onClose }: ApiDocsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-docs-title"
    >
      <div className="bg-white border border-[#E5E1D8] rounded-xl w-full max-w-3xl max-h-[88vh] overflow-y-auto">
        <div className="sticky top-0 flex items-center justify-between px-6 py-4 bg-white border-b border-[#E5E1D8]">
          <div>
            <h2 id="api-docs-title" className="font-display text-xl font-semibold text-[#181816]">
              REST API Endpoint Specification
            </h2>
            <p className="text-xs text-[#5C5852]">
              Live Express + SQLite endpoints backing /api/v1/hall-bookings
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API specification"
            className="p-2 text-[#5C5852] hover:text-[#181816] rounded-lg hover:bg-[#F3F1EC] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="overflow-x-auto border border-[#E5E1D8] rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAF9F7] border-b border-[#E5E1D8] text-[#5C5852]">
                  <th className="py-2.5 px-3 font-semibold">Method</th>
                  <th className="py-2.5 px-3 font-semibold">Path</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold">Behavior</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {ENDPOINTS.map((ep) => (
                  <tr key={`${ep.method}-${ep.path}`}>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#14532D] whitespace-nowrap">
                      {ep.method}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#181816]">{ep.path}</td>
                    <td className="py-2.5 px-3 font-mono text-[#5C5852] whitespace-nowrap">
                      {ep.status}
                    </td>
                    <td className="py-2.5 px-3 text-[#44403C]">{ep.desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-[#FAF9F7] border border-[#E5E1D8] rounded-lg p-4 text-xs space-y-2">
            <div className="font-semibold text-[#181816]">Validation & Conflict Rules</div>
            <ul className="list-disc list-inside space-y-1 text-[#5C5852]">
              <li>CustomerName &amp; HallName must be non-blank (2–100 characters).</li>
              <li>EventDate must be a valid YYYY-MM-DD date strictly in the future.</li>
              <li>HallCapacity must be an integer greater than 50 (and within venue cap).</li>
              <li>RentAmount must be strictly greater than 0.</li>
              <li>
                Double-booking conflict check rejects overlapping active slots (FULL_DAY, MORNING,
                EVENING) on the same hall and date with HTTP 409 Conflict.
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
