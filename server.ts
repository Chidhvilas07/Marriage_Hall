import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { HallRepository, MarriageHallRepository } from './src/server/db.ts';
import {
  isValidIsoCalendarDate,
  validateBookingPayload,
} from './src/server/validation.ts';
import type { BookingStatus, TimeSlot } from './src/types/booking.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // --- Hall Catalog Endpoints ---
  app.get('/api/v1/halls', (_req: Request, res: Response) => {
    const halls = HallRepository.findAll();
    res.status(200).json(halls);
  });

  // --- Booking Analytics & Calendar Availability (must be registered before /:id) ---
  app.get('/api/v1/hall-bookings/analytics/summary', (_req: Request, res: Response) => {
    const summary = MarriageHallRepository.getAnalyticsSummary();
    res.status(200).json(summary);
  });

  app.get('/api/v1/hall-bookings/availability', (req: Request, res: Response) => {
    const month = typeof req.query.month === 'string' ? req.query.month.trim() : '';
    const hallName = typeof req.query.hallName === 'string' ? req.query.hallName.trim() : undefined;

    if (!/^\d{4}-\d{2}$/.test(month)) {
      res.status(400).json({
        error: 'Query parameter "month" must be in YYYY-MM format.',
        code: 'INVALID_MONTH',
      });
      return;
    }

    const bookings = MarriageHallRepository.findByMonthAndOptionalHall(month, hallName);
    res.status(200).json(bookings);
  });

  app.get('/api/v1/hall-bookings/check-conflict', (req: Request, res: Response) => {
    const hallName = typeof req.query.hallName === 'string' ? req.query.hallName.trim() : '';
    const eventDate = typeof req.query.eventDate === 'string' ? req.query.eventDate.trim() : '';
    const timeSlotRaw =
      typeof req.query.timeSlot === 'string' ? req.query.timeSlot.trim().toUpperCase() : 'FULL_DAY';
    const excludeIdRaw = req.query.excludeId ? Number(req.query.excludeId) : undefined;

    if (!hallName || !isValidIsoCalendarDate(eventDate)) {
      res.status(400).json({
        error: 'hallName and valid YYYY-MM-DD eventDate are required.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const timeSlot: TimeSlot =
      timeSlotRaw === 'MORNING' || timeSlotRaw === 'EVENING' ? timeSlotRaw : 'FULL_DAY';
    const conflict = MarriageHallRepository.findConflict({
      hallName,
      eventDate,
      timeSlot,
      excludeBookingId: Number.isInteger(excludeIdRaw) ? excludeIdRaw : undefined,
    });

    res.status(200).json({
      available: conflict === null,
      conflict,
    });
  });

  // --- Spec Report Endpoints: /api/v1/hall-bookings/reports/{dates|capacity|status} ---
  app.get('/api/v1/hall-bookings/reports/dates', (req: Request, res: Response) => {
    const start = typeof req.query.start === 'string' ? req.query.start.trim() : '';
    const end = typeof req.query.end === 'string' ? req.query.end.trim() : '';

    if (!isValidIsoCalendarDate(start) || !isValidIsoCalendarDate(end)) {
      res.status(400).json({
        error: 'Both start and end dates must be valid YYYY-MM-DD dates.',
        code: 'INVALID_DATE_RANGE',
      });
      return;
    }

    if (start > end) {
      res.status(400).json({
        error: 'Start date cannot be later than end date.',
        code: 'INVALID_DATE_RANGE',
      });
      return;
    }

    const results = MarriageHallRepository.findByEventDateBetween(start, end);
    res.status(200).json(results);
  });

  app.get('/api/v1/hall-bookings/reports/capacity', (req: Request, res: Response) => {
    const minCapRaw = req.query.minCapacity;
    const minCapacity = Number(minCapRaw);

    if (minCapRaw === undefined || !Number.isInteger(minCapacity) || minCapacity < 1) {
      res.status(400).json({
        error: 'Query parameter "minCapacity" must be a positive integer.',
        code: 'INVALID_CAPACITY_PARAM',
      });
      return;
    }

    const results = MarriageHallRepository.findByHallCapacityGreaterThanEqual(minCapacity);
    res.status(200).json(results);
  });

  app.get('/api/v1/hall-bookings/reports/status', (req: Request, res: Response) => {
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';
    const allowed: ReadonlySet<BookingStatus> = new Set(['CONFIRMED', 'PENDING', 'CANCELLED']);

    if (!allowed.has(status as BookingStatus)) {
      res.status(400).json({
        error: 'Query parameter "status" must be CONFIRMED, PENDING, or CANCELLED.',
        code: 'INVALID_STATUS_PARAM',
      });
      return;
    }

    const results = MarriageHallRepository.findByBookingStatusIgnoreCase(status);
    res.status(200).json(results);
  });

  // --- Core CRUD Endpoints: /api/v1/hall-bookings ---
  app.get('/api/v1/hall-bookings', (_req: Request, res: Response) => {
    const allBookings = MarriageHallRepository.findAll();
    res.status(200).json(allBookings);
  });

  app.get('/api/v1/hall-bookings/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({
        error: 'Booking ID must be a positive integer.',
        code: 'INVALID_ID',
      });
      return;
    }

    const booking = MarriageHallRepository.findById(id);
    if (!booking) {
      res.status(404).json({
        error: `Booking #${id} not found.`,
        code: 'NOT_FOUND',
      });
      return;
    }

    res.status(200).json(booking);
  });

  app.post('/api/v1/hall-bookings', (req: Request, res: Response) => {
    const bodyHallName =
      req.body && typeof req.body.hallName === 'string' ? req.body.hallName.trim() : '';
    const matchedHall = bodyHallName ? HallRepository.findByNameIgnoreCase(bodyHallName) : null;

    const validation = validateBookingPayload(req.body, {
      hallMaxCapacity: matchedHall ? matchedHall.maxCapacity : null,
      allowPastForCancelled: false,
    });

    if (validation.ok === false) {
      res.status(400).json({
        error: validation.message,
        code: 'VALIDATION_ERROR',
        fieldErrors: validation.fieldErrors,
      });
      return;
    }

    const data = validation.data;
    if (data.bookingStatus !== 'CANCELLED') {
      const conflict = MarriageHallRepository.findConflict({
        hallName: data.hallName,
        eventDate: data.eventDate,
        timeSlot: data.timeSlot,
      });
      if (conflict) {
        res.status(409).json({
          error: `Double-booking conflict: "${conflict.hallName}" already has ${conflict.bookingRef} (${conflict.customerName}, ${conflict.timeSlot}) on ${conflict.eventDate}.`,
          code: 'BOOKING_CONFLICT',
          conflict,
        });
        return;
      }
    }

    const created = MarriageHallRepository.create(data);
    res.status(201).json(created);
  });

  app.put('/api/v1/hall-bookings/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({
        error: 'Booking ID must be a positive integer.',
        code: 'INVALID_ID',
      });
      return;
    }

    const existing = MarriageHallRepository.findById(id);
    if (!existing) {
      res.status(404).json({
        error: `Booking #${id} not found.`,
        code: 'NOT_FOUND',
      });
      return;
    }

    const bodyHallName =
      req.body && typeof req.body.hallName === 'string' ? req.body.hallName.trim() : '';
    const matchedHall = bodyHallName ? HallRepository.findByNameIgnoreCase(bodyHallName) : null;

    const validation = validateBookingPayload(req.body, {
      hallMaxCapacity: matchedHall ? matchedHall.maxCapacity : null,
      allowPastForCancelled: true,
    });

    if (validation.ok === false) {
      res.status(400).json({
        error: validation.message,
        code: 'VALIDATION_ERROR',
        fieldErrors: validation.fieldErrors,
      });
      return;
    }

    const data = validation.data;
    if (data.bookingStatus !== 'CANCELLED') {
      const conflict = MarriageHallRepository.findConflict({
        hallName: data.hallName,
        eventDate: data.eventDate,
        timeSlot: data.timeSlot,
        excludeBookingId: id,
      });
      if (conflict) {
        res.status(409).json({
          error: `Double-booking conflict: "${conflict.hallName}" already has ${conflict.bookingRef} (${conflict.customerName}, ${conflict.timeSlot}) on ${conflict.eventDate}.`,
          code: 'BOOKING_CONFLICT',
          conflict,
        });
        return;
      }
    }

    const updated = MarriageHallRepository.update(id, data);
    res.status(200).json(updated);
  });

  app.patch('/api/v1/hall-bookings/:id/payment', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid booking ID.', code: 'INVALID_ID' });
      return;
    }

    const existing = MarriageHallRepository.findById(id);
    if (!existing) {
      res.status(404).json({ error: `Booking #${id} not found.`, code: 'NOT_FOUND' });
      return;
    }

    if (existing.bookingStatus === 'CANCELLED') {
      res.status(400).json({
        error: 'Cannot record payment for a cancelled booking.',
        code: 'INVALID_OPERATION',
      });
      return;
    }

    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400).json({
        error: 'Payment amount must be greater than 0.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    if (amount > existing.balanceDue) {
      res.status(400).json({
        error: `Payment amount (₹${amount.toLocaleString('en-IN')}) exceeds balance due (₹${existing.balanceDue.toLocaleString('en-IN')}).`,
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const updated = MarriageHallRepository.recordPayment(id, Math.round(amount * 100) / 100);
    res.status(200).json(updated);
  });

  app.delete('/api/v1/hall-bookings/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({
        error: 'Booking ID must be a positive integer.',
        code: 'INVALID_ID',
      });
      return;
    }

    const deleted = MarriageHallRepository.deleteById(id);
    if (!deleted) {
      res.status(404).json({
        error: `Booking #${id} not found.`,
        code: 'NOT_FOUND',
      });
      return;
    }

    res.status(204).send();
  });

  // --- Vite Dev / Production Static Handling ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build artifacts not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aurelia Pavilions server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
