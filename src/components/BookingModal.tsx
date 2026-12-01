import { FormEvent, useEffect, useMemo, useState } from 'react';
import { X, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ApiRequestError, BookingApi } from '../lib/api';
import {
  ClientFormValues,
  formatCurrency,
  getFutureDateIso,
  getTomorrowIsoDate,
  validateBookingClient,
} from '../lib/format';
import {
  BookingStatus,
  CATERING_RATES,
  CateringPackage,
  ConflictInfo,
  DECOR_RATES,
  DecorTier,
  EVENT_TYPES,
  EventType,
  HallBookingDTO,
  HallCatalogItem,
  TIME_SLOT_LABELS,
  TimeSlot,
  calculatePricingBreakdown,
} from '../types/booking';

interface BookingModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialBooking?: HallBookingDTO | null;
  prefillHallName?: string;
  prefillDate?: string;
  halls: HallCatalogItem[];
  onClose: () => void;
  onSuccess: (saved: HallBookingDTO, action: 'create' | 'edit') => void;
}

export function BookingModal({
  isOpen,
  mode,
  initialBooking,
  prefillHallName,
  prefillDate,
  halls,
  onClose,
  onSuccess,
}: BookingModalProps) {
  const defaultHall = useMemo(() => {
    if (prefillHallName) {
      return halls.find((h) => h.name === prefillHallName) || halls[0];
    }
    return halls[0];
  }, [halls, prefillHallName]);

  const [values, setValues] = useState<ClientFormValues>({
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    hallName: defaultHall?.name || 'Royal Darbar Grand Ballroom',
    eventType: 'Wedding',
    eventDate: prefillDate || getFutureDateIso(10),
    timeSlot: 'FULL_DAY',
    hallCapacity: String(defaultHall?.maxCapacity || 600),
    expectedGuests: String(Math.min(400, defaultHall?.maxCapacity || 400)),
    rentAmount: String(defaultHall?.baseRent || 285000),
    cateringPackage: 'ROYAL_VEG',
    decorTier: 'CLASSIC',
    advancePaid: '100000',
    bookingStatus: 'CONFIRMED',
    specialRequests: '',
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [conflictState, setConflictState] = useState<{
    checking: boolean;
    available: boolean | null;
    conflict: ConflictInfo | null;
  }>({ checking: false, available: null, conflict: null });

  useEffect(() => {
    if (!isOpen) return;
    setFieldErrors({});
    setServerError(null);

    if (mode === 'edit' && initialBooking) {
      setValues({
        customerName: initialBooking.customerName,
        customerPhone: initialBooking.customerPhone,
        customerEmail: initialBooking.customerEmail,
        hallName: initialBooking.hallName,
        eventType: initialBooking.eventType,
        eventDate: initialBooking.eventDate,
        timeSlot: initialBooking.timeSlot,
        hallCapacity: String(initialBooking.hallCapacity),
        expectedGuests: String(initialBooking.expectedGuests),
        rentAmount: String(initialBooking.rentAmount),
        cateringPackage: initialBooking.cateringPackage,
        decorTier: initialBooking.decorTier,
        advancePaid: String(initialBooking.advancePaid),
        bookingStatus: initialBooking.bookingStatus,
        specialRequests: initialBooking.specialRequests || '',
      });
    } else {
      const targetHall =
        (prefillHallName && halls.find((h) => h.name === prefillHallName)) || halls[0];
      setValues({
        customerName: '',
        customerPhone: '',
        customerEmail: '',
        hallName: prefillHallName || targetHall?.name || 'Royal Darbar Grand Ballroom',
        eventType: 'Wedding',
        eventDate: prefillDate || getFutureDateIso(10),
        timeSlot: 'FULL_DAY',
        hallCapacity: String(targetHall?.maxCapacity || 600),
        expectedGuests: String(Math.min(300, targetHall?.maxCapacity || 300)),
        rentAmount: String(targetHall?.baseRent || 285000),
        cateringPackage: 'ROYAL_VEG',
        decorTier: 'CLASSIC',
        advancePaid: '100000',
        bookingStatus: 'CONFIRMED',
        specialRequests: '',
      });
    }
  }, [isOpen, mode, initialBooking, prefillHallName, prefillDate, halls]);

  const matchedHall = useMemo(
    () => halls.find((h) => h.name.toLowerCase() === values.hallName.trim().toLowerCase()) || null,
    [halls, values.hallName]
  );

  // Real-time double-booking conflict preview against server database
  useEffect(() => {
    if (!isOpen) return;
    if (!values.hallName.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(values.eventDate)) {
      setConflictState({ checking: false, available: null, conflict: null });
      return;
    }
    if (values.bookingStatus === 'CANCELLED') {
      setConflictState({ checking: false, available: true, conflict: null });
      return;
    }

    let cancelled = false;
    setConflictState((prev) => ({ ...prev, checking: true }));
    const timer = setTimeout(() => {
      BookingApi.checkConflict({
        hallName: values.hallName.trim(),
        eventDate: values.eventDate,
        timeSlot: values.timeSlot,
        excludeId: mode === 'edit' && initialBooking ? initialBooking.bookingId : undefined,
      })
        .then((res) => {
          if (!cancelled) {
            setConflictState({ checking: false, available: res.available, conflict: res.conflict });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setConflictState({ checking: false, available: null, conflict: null });
          }
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, values.hallName, values.eventDate, values.timeSlot, values.bookingStatus, mode, initialBooking]);

  const pricing = useMemo(
    () =>
      calculatePricingBreakdown({
        rentAmount: Number(values.rentAmount) || 0,
        expectedGuests: Number(values.expectedGuests) || 0,
        cateringPackage: values.cateringPackage,
        decorTier: values.decorTier,
        advancePaid: Number(values.advancePaid) || 0,
      }),
    [
      values.rentAmount,
      values.expectedGuests,
      values.cateringPackage,
      values.decorTier,
      values.advancePaid,
    ]
  );

  if (!isOpen) return null;

  const handleHallSelect = (hallName: string) => {
    const found = halls.find((h) => h.name === hallName);
    setValues((prev) => ({
      ...prev,
      hallName,
      hallCapacity: found ? String(found.maxCapacity) : prev.hallCapacity,
      rentAmount: found ? String(found.baseRent) : prev.rentAmount,
      expectedGuests: found
        ? String(Math.min(Number(prev.expectedGuests) || 200, found.maxCapacity))
        : prev.expectedGuests,
    }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.hallName;
      delete next.hallCapacity;
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);

    const errors = validateBookingClient(values, {
      hallMaxCapacity: matchedHall ? matchedHall.maxCapacity : null,
      isEditCancelled: mode === 'edit' && values.bookingStatus === 'CANCELLED',
    });

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setServerError(Object.values(errors)[0]);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        customerName: values.customerName.trim(),
        customerPhone: values.customerPhone.trim(),
        customerEmail: values.customerEmail.trim(),
        hallName: values.hallName.trim(),
        eventType: values.eventType as EventType,
        eventDate: values.eventDate,
        timeSlot: values.timeSlot,
        hallCapacity: Number(values.hallCapacity),
        expectedGuests: Number(values.expectedGuests),
        rentAmount: Number(values.rentAmount),
        cateringPackage: values.cateringPackage,
        decorTier: values.decorTier,
        advancePaid: Number(values.advancePaid || '0'),
        bookingStatus: values.bookingStatus,
        specialRequests: values.specialRequests.trim(),
      };

      const saved =
        mode === 'edit' && initialBooking
          ? await BookingApi.updateBooking(initialBooking.bookingId, payload)
          : await BookingApi.createBooking(payload);

      onSuccess(saved, mode);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setServerError(err.message);
        if (err.fieldErrors) {
          setFieldErrors(err.fieldErrors);
        }
      } else {
        setServerError('Unable to save booking. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputBase =
    'w-full h-10 px-3 text-sm bg-white border rounded-lg text-[#181816] focus:outline-none focus:ring-2 focus:ring-[#14532D]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="bg-[#FAF9F7] border border-[#E5E1D8] rounded-xl w-full max-w-4xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white border-b border-[#E5E1D8]">
          <div>
            <h2 id="booking-modal-title" className="font-display text-2xl font-semibold text-[#181816]">
              {mode === 'edit' && initialBooking
                ? `Edit Reservation ${initialBooking.bookingRef}`
                : 'New Pavilion Reservation'}
            </h2>
            <p className="text-xs text-[#5C5852] mt-0.5">
              All fields are validated on both client and server with automatic conflict locking.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-[#5C5852] hover:text-[#181816] rounded-lg hover:bg-[#F3F1EC] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="p-6 space-y-6">
          {serverError && (
            <div
              role="alert"
              className="flex items-start gap-3 p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-sm"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          {/* Live Conflict Banner */}
          {values.bookingStatus !== 'CANCELLED' && (
            <div
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-xs ${
                conflictState.checking
                  ? 'bg-[#F3F1EC] border-[#E5E1D8] text-[#5C5852]'
                  : conflictState.available === false
                  ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                  : conflictState.available === true
                  ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                  : 'bg-[#F3F1EC] border-[#E5E1D8] text-[#5C5852]'
              }`}
            >
              <div className="flex items-center gap-2">
                {conflictState.available === false ? (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {conflictState.checking
                    ? 'Checking hall availability...'
                    : conflictState.available === false && conflictState.conflict
                    ? `Slot Conflict: ${conflictState.conflict.hallName} is already reserved (${conflictState.conflict.bookingRef} · ${conflictState.conflict.customerName}, ${conflictState.conflict.timeSlot}).`
                    : conflictState.available === true
                    ? `Slot Available: ${values.hallName} is open on ${values.eventDate} (${values.timeSlot}).`
                    : 'Select hall, date, and slot to verify live availability.'}
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Columns: Form Fields */}
            <div className="lg:col-span-2 space-y-5">
              {/* Client Details */}
              <div className="bg-white border border-[#E5E1D8] rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-semibold text-[#181816]">Client & Event Details</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Customer / Host Name *
                    </label>
                    <input
                      type="text"
                      value={values.customerName}
                      onChange={(e) => setValues({ ...values, customerName: e.target.value })}
                      placeholder="e.g., Aarav & Meera Deshmukh"
                      className={`${inputBase} ${
                        fieldErrors.customerName ? 'border-[#DC2626]' : 'border-[#D8D3C8]'
                      }`}
                    />
                    {fieldErrors.customerName && (
                      <p className="text-xs text-[#DC2626] mt-1">{fieldErrors.customerName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      value={values.customerPhone}
                      onChange={(e) => setValues({ ...values, customerPhone: e.target.value })}
                      placeholder="+91 98450 22190"
                      className={`${inputBase} ${
                        fieldErrors.customerPhone ? 'border-[#DC2626]' : 'border-[#D8D3C8]'
                      }`}
                    />
                    {fieldErrors.customerPhone && (
                      <p className="text-xs text-[#DC2626] mt-1">{fieldErrors.customerPhone}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      value={values.customerEmail}
                      onChange={(e) => setValues({ ...values, customerEmail: e.target.value })}
                      placeholder="client@example.com"
                      className={`${inputBase} ${
                        fieldErrors.customerEmail ? 'border-[#DC2626]' : 'border-[#D8D3C8]'
                      }`}
                    />
                    {fieldErrors.customerEmail && (
                      <p className="text-xs text-[#DC2626] mt-1">{fieldErrors.customerEmail}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Event Type
                    </label>
                    <select
                      value={values.eventType}
                      onChange={(e) => setValues({ ...values, eventType: e.target.value })}
                      className={`${inputBase} border-[#D8D3C8]`}
                    >
                      {EVENT_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Booking Status *
                    </label>
                    <select
                      value={values.bookingStatus}
                      onChange={(e) =>
                        setValues({ ...values, bookingStatus: e.target.value as BookingStatus })
                      }
                      className={`${inputBase} border-[#D8D3C8]`}
                    >
                      <option value="CONFIRMED">CONFIRMED</option>
                      <option value="PENDING">PENDING</option>
                      <option value="CANCELLED">CANCELLED</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Venue & Schedule */}
              <div className="bg-white border border-[#E5E1D8] rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-semibold text-[#181816]">Venue, Schedule & Capacity</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Marriage Hall / Pavilion *
                    </label>
                    <select
                      value={values.hallName}
                      onChange={(e) => handleHallSelect(e.target.value)}
                      className={`${inputBase} ${
                        fieldErrors.hallName ? 'border-[#DC2626]' : 'border-[#D8D3C8]'
                      }`}
                    >
                      {halls.map((h) => (
                        <option key={h.id} value={h.name}>
                          {h.name} (Max {h.maxCapacity} · {formatCurrency(h.baseRent)})
                        </option>
                      ))}
                    </select>
                    {fieldErrors.hallName && (
                      <p className="text-xs text-[#DC2626] mt-1">{fieldErrors.hallName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Event Date (Future Date) *
                    </label>
                    <input
                      type="date"
                      min={values.bookingStatus === 'CANCELLED' ? undefined : getTomorrowIsoDate()}
                      value={values.eventDate}
                      onChange={(e) => setValues({ ...values, eventDate: e.target.value })}
                      className={`${inputBase} font-mono tabular-nums ${
                        fieldErrors.eventDate ? 'border-[#DC2626]' : 'border-[#D8D3C8]'
                      }`}
                    />
                    {fieldErrors.eventDate && (
                      <p className="text-xs text-[#DC2626] mt-1">{fieldErrors.eventDate}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Time Slot *
                    </label>
                    <select
                      value={values.timeSlot}
                      onChange={(e) =>
                        setValues({ ...values, timeSlot: e.target.value as TimeSlot })
                      }
                      className={`${inputBase} border-[#D8D3C8]`}
                    >
                      {(Object.keys(TIME_SLOT_LABELS) as TimeSlot[]).map((slot) => (
                        <option key={slot} value={slot}>
                          {TIME_SLOT_LABELS[slot]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Hall Capacity (&gt; 50) *
                    </label>
                    <input
                      type="number"
                      min={51}
                      max={matchedHall ? matchedHall.maxCapacity : 5000}
                      value={values.hallCapacity}
                      onChange={(e) => setValues({ ...values, hallCapacity: e.target.value })}
                      className={`${inputBase} font-mono tabular-nums ${
                        fieldErrors.hallCapacity ? 'border-[#DC2626]' : 'border-[#D8D3C8]'
                      }`}
                    />
                    {fieldErrors.hallCapacity && (
                      <p className="text-xs text-[#DC2626] mt-1">{fieldErrors.hallCapacity}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Expected Guests *
                    </label>
                    <input
                      type="number"
                      min={20}
                      value={values.expectedGuests}
                      onChange={(e) => setValues({ ...values, expectedGuests: e.target.value })}
                      className={`${inputBase} font-mono tabular-nums ${
                        fieldErrors.expectedGuests ? 'border-[#DC2626]' : 'border-[#D8D3C8]'
                      }`}
                    />
                    {fieldErrors.expectedGuests && (
                      <p className="text-xs text-[#DC2626] mt-1">{fieldErrors.expectedGuests}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Packages & Notes */}
              <div className="bg-white border border-[#E5E1D8] rounded-xl p-5 space-y-4">
                <h3 className="text-sm font-semibold text-[#181816]">
                  Tariff, Catering & Decor Packages
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Hall Rent Amount (₹, &gt; 0) *
                    </label>
                    <input
                      type="number"
                      min={1}
                      step="100"
                      value={values.rentAmount}
                      onChange={(e) => setValues({ ...values, rentAmount: e.target.value })}
                      className={`${inputBase} font-mono tabular-nums ${
                        fieldErrors.rentAmount ? 'border-[#DC2626]' : 'border-[#D8D3C8]'
                      }`}
                    />
                    {fieldErrors.rentAmount && (
                      <p className="text-xs text-[#DC2626] mt-1">{fieldErrors.rentAmount}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Advance Paid (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="500"
                      value={values.advancePaid}
                      onChange={(e) => setValues({ ...values, advancePaid: e.target.value })}
                      className={`${inputBase} font-mono tabular-nums ${
                        fieldErrors.advancePaid ? 'border-[#DC2626]' : 'border-[#D8D3C8]'
                      }`}
                    />
                    {fieldErrors.advancePaid && (
                      <p className="text-xs text-[#DC2626] mt-1">{fieldErrors.advancePaid}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Catering Tier
                    </label>
                    <select
                      value={values.cateringPackage}
                      onChange={(e) =>
                        setValues({ ...values, cateringPackage: e.target.value as CateringPackage })
                      }
                      className={`${inputBase} border-[#D8D3C8]`}
                    >
                      {(Object.keys(CATERING_RATES) as CateringPackage[]).map((key) => (
                        <option key={key} value={key}>
                          {CATERING_RATES[key].label}{' '}
                          {CATERING_RATES[key].perGuest > 0
                            ? `(₹${CATERING_RATES[key].perGuest}/guest)`
                            : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Decor Tier
                    </label>
                    <select
                      value={values.decorTier}
                      onChange={(e) =>
                        setValues({ ...values, decorTier: e.target.value as DecorTier })
                      }
                      className={`${inputBase} border-[#D8D3C8]`}
                    >
                      {(Object.keys(DECOR_RATES) as DecorTier[]).map((key) => (
                        <option key={key} value={key}>
                          {DECOR_RATES[key].label} ({formatCurrency(DECOR_RATES[key].flatCost)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Special Requests / Ritual Notes
                    </label>
                    <textarea
                      rows={2}
                      value={values.specialRequests}
                      onChange={(e) => setValues({ ...values, specialRequests: e.target.value })}
                      placeholder="Stage dimensions, Jain kitchen counters, valet instructions..."
                      className="w-full p-3 text-sm bg-white border border-[#D8D3C8] rounded-lg text-[#181816] focus:outline-none focus:ring-2 focus:ring-[#14532D]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Live Itemized Estimate */}
            <div className="space-y-4">
              <div className="bg-white border border-[#E5E1D8] rounded-xl p-5 sticky top-20">
                <h3 className="font-display text-lg font-semibold text-[#181816] mb-1">
                  Tariff Summary
                </h3>
                <p className="text-xs text-[#5C5852] mb-4">
                  Live estimate including 18% GST hospitality tax
                </p>

                <dl className="space-y-3 text-sm border-t border-[#F0EDE6] pt-4">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5C5852]">Base Hall Rent</dt>
                    <dd className="font-mono tabular-nums text-[#181816]">
                      {formatCurrency(Number(values.rentAmount) || 0)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5C5852]">
                      Catering ({values.expectedGuests || 0} guests)
                    </dt>
                    <dd className="font-mono tabular-nums text-[#181816]">
                      {formatCurrency(pricing.cateringCost)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5C5852]">Decor Package</dt>
                    <dd className="font-mono tabular-nums text-[#181816]">
                      {formatCurrency(pricing.decorCost)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 pt-2 border-t border-[#F0EDE6]">
                    <dt className="text-[#5C5852]">Taxable Subtotal</dt>
                    <dd className="font-mono tabular-nums text-[#181816]">
                      {formatCurrency(pricing.subtotal)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#5C5852]">GST (18%)</dt>
                    <dd className="font-mono tabular-nums text-[#181816]">
                      {formatCurrency(pricing.gstAmount)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 pt-3 border-t border-[#E5E1D8] font-semibold">
                    <dt className="text-[#181816]">Total Payable</dt>
                    <dd className="font-mono tabular-nums text-[#181816] text-base">
                      {formatCurrency(pricing.totalAmount)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 text-xs">
                    <dt className="text-[#5C5852]">Advance Received</dt>
                    <dd className="font-mono tabular-nums text-[#15803D]">
                      − {formatCurrency(Number(values.advancePaid) || 0)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2 pt-2 border-t border-[#F0EDE6] font-semibold">
                    <dt className="text-[#181816]">Balance Due</dt>
                    <dd className="font-mono tabular-nums text-[#B45309]">
                      {formatCurrency(pricing.balanceDue)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-6 space-y-2.5">
                  <button
                    type="submit"
                    disabled={submitting || (conflictState.available === false && values.bookingStatus !== 'CANCELLED')}
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-[#14532D] hover:bg-[#0F3F22] disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                  >
                    {submitting
                      ? 'Saving Reservation...'
                      : mode === 'edit'
                      ? 'Save Changes'
                      : 'Confirm Reservation'}
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full py-2.5 px-4 text-sm font-medium text-[#44403C] bg-white border border-[#D8D3C8] hover:bg-[#F3F1EC] rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
