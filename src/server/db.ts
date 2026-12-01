import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import {
  type BookingAnalyticsSummary,
  type BookingStatus,
  type CateringPackage,
  type ConflictInfo,
  type DecorTier,
  type HallBookingDTO,
  type HallCatalogItem,
  type TimeSlot,
  calculatePricingBreakdown,
} from '../types/booking.ts';
import { type NormalizedBookingPayload, getTodayIsoDate, slotsOverlap } from './validation.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'marriage_hall.db');
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS Halls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL,
    maxCapacity INTEGER NOT NULL,
    baseRent REAL NOT NULL,
    location TEXT NOT NULL,
    parkingSpaces INTEGER NOT NULL,
    bridalSuites INTEGER NOT NULL,
    airConditioned INTEGER NOT NULL DEFAULT 1,
    imageUrl TEXT NOT NULL,
    description TEXT NOT NULL,
    amenitiesJson TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS MarriageHallBookings (
    bookingId INTEGER PRIMARY KEY AUTOINCREMENT,
    bookingRef TEXT NOT NULL UNIQUE,
    customerName TEXT NOT NULL,
    customerPhone TEXT NOT NULL,
    customerEmail TEXT NOT NULL,
    hallName TEXT NOT NULL,
    eventType TEXT NOT NULL,
    eventDate TEXT NOT NULL,
    timeSlot TEXT NOT NULL DEFAULT 'FULL_DAY',
    hallCapacity INTEGER NOT NULL,
    expectedGuests INTEGER NOT NULL,
    rentAmount REAL NOT NULL,
    cateringPackage TEXT NOT NULL DEFAULT 'NONE',
    decorTier TEXT NOT NULL DEFAULT 'CLASSIC',
    cateringCost REAL NOT NULL DEFAULT 0,
    decorCost REAL NOT NULL DEFAULT 0,
    gstAmount REAL NOT NULL DEFAULT 0,
    totalAmount REAL NOT NULL DEFAULT 0,
    advancePaid REAL NOT NULL DEFAULT 0,
    balanceDue REAL NOT NULL DEFAULT 0,
    bookingStatus TEXT NOT NULL,
    specialRequests TEXT NOT NULL DEFAULT '',
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_bookings_hall_date ON MarriageHallBookings(hallName, eventDate);
  CREATE INDEX IF NOT EXISTS idx_bookings_status ON MarriageHallBookings(bookingStatus);
  CREATE INDEX IF NOT EXISTS idx_bookings_date ON MarriageHallBookings(eventDate);
`);

function addDaysToToday(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + days);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function seedInitialData(): void {
  const hallCount = db.prepare('SELECT COUNT(*) as count FROM Halls').get() as { count: number };
  if (hallCount.count === 0) {
    const insertHall = db.prepare(`
      INSERT INTO Halls (
        name, slug, category, maxCapacity, baseRent, location,
        parkingSpaces, bridalSuites, airConditioned, imageUrl, description, amenitiesJson
      ) VALUES (
        @name, @slug, @category, @maxCapacity, @baseRent, @location,
        @parkingSpaces, @bridalSuites, @airConditioned, @imageUrl, @description, @amenitiesJson
      )
    `);

    const defaultHalls = [
      {
        name: 'Royal Darbar Grand Ballroom',
        slug: 'royal-darbar',
        category: 'Heritage Ballroom',
        maxCapacity: 850,
        baseRent: 285000,
        location: 'East Heritage Wing',
        parkingSpaces: 220,
        bridalSuites: 4,
        airConditioned: 1,
        imageUrl: '/src/assets/images/hall_royal_darbar_1796103473274.jpg',
        description:
          'Pillarless sandstone ballroom with soaring 32-foot chandelier vaults, acoustic concert rigging, and dedicated pre-function foyer.',
        amenitiesJson: JSON.stringify([
          'Central Chilled Air Conditioning',
          '4 Private Bridal Suites',
          '220 Valet Parking Bays',
          'Dedicated Catering Prep Kitchen',
          'Dual Backup Generators',
        ]),
      },
      {
        name: 'Emerald Courtyard Lawn',
        slug: 'emerald-courtyard',
        category: 'Garden Courtyard',
        maxCapacity: 600,
        baseRent: 215000,
        location: 'South Colonnade Gardens',
        parkingSpaces: 160,
        bridalSuites: 2,
        airConditioned: 0,
        imageUrl: '/src/assets/images/hall_emerald_courtyard_1796103474064.jpg',
        description:
          'Manicured open-air wedding lawn framed by travertine colonnades, engineered weather-ready canopy anchors, and twilight garden lighting.',
        amenitiesJson: JSON.stringify([
          'Open-Air Colonnade Pavilion',
          'Rain-Ready Canopy Anchors',
          '2 Changing Pavilions',
          '160 Valet Parking Bays',
          'Outdoor Sound Permit Ready',
        ]),
      },
      {
        name: 'Pearl Glass Conservatory',
        slug: 'pearl-conservatory',
        category: 'Glass Conservatory',
        maxCapacity: 320,
        baseRent: 165000,
        location: 'Botanical Atrium Wing',
        parkingSpaces: 110,
        bridalSuites: 2,
        airConditioned: 1,
        imageUrl: '/src/assets/images/hall_pearl_conservatory_1796103474398.jpg',
        description:
          'Sunlit bronze-and-glass botanical hall surrounded by mature olive trees, ideal for daytime muhurthams, engagements, and intimate receptions.',
        amenitiesJson: JSON.stringify([
          'Climate-Controlled Glass Atrium',
          'Natural Daylight Architecture',
          '2 Executive Green Rooms',
          'Acoustic Glass Insulation',
          'Direct Garden Terrace Access',
        ]),
      },
      {
        name: 'Saffron Sky Terrace',
        slug: 'saffron-terrace',
        category: 'Rooftop Terrace',
        maxCapacity: 180,
        baseRent: 115000,
        location: 'Penthouse Level 09',
        parkingSpaces: 85,
        bridalSuites: 1,
        airConditioned: 0,
        imageUrl: '/src/assets/images/hall_saffron_terrace_1796103475311.jpg',
        description:
          'Elevated travertine rooftop deck overlooking the city horizon, built for sangeet evenings, cocktail receptions, and sunset vows.',
        amenitiesJson: JSON.stringify([
          'Panoramic Horizon Deck',
          'Architectural Pergola Lighting',
          '1 VIP Lounge Suite',
          'Dedicated Cocktail Service Bar',
          'Private Express Elevator',
        ]),
      },
    ];

    const insertManyHalls = db.transaction((items: typeof defaultHalls) => {
      for (const h of items) insertHall.run(h);
    });
    insertManyHalls(defaultHalls);
  }

  const bookingCount = db
    .prepare('SELECT COUNT(*) as count FROM MarriageHallBookings')
    .get() as { count: number };
  if (bookingCount.count === 0) {
    const nowIso = new Date().toISOString();
    const seedEntries: Array<{
      customerName: string;
      customerPhone: string;
      customerEmail: string;
      hallName: string;
      eventType: string;
      daysAhead: number;
      timeSlot: TimeSlot;
      hallCapacity: number;
      expectedGuests: number;
      rentAmount: number;
      cateringPackage: CateringPackage;
      decorTier: DecorTier;
      advancePaid: number;
      bookingStatus: BookingStatus;
      specialRequests: string;
    }> = [
      {
        customerName: 'Aarav & Meera Deshmukh',
        customerPhone: '+91 98450 22190',
        customerEmail: 'aarav.deshmukh@example.com',
        hallName: 'Royal Darbar Grand Ballroom',
        eventType: 'Wedding',
        daysAhead: 14,
        timeSlot: 'FULL_DAY',
        hallCapacity: 800,
        expectedGuests: 720,
        rentAmount: 285000,
        cateringPackage: 'GRAND_FEAST',
        decorTier: 'HERITAGE_MANDAP',
        advancePaid: 750000,
        bookingStatus: 'CONFIRMED',
        specialRequests: 'Traditional South Indian brass lamp entrance & separate Jain dining counter.',
      },
      {
        customerName: 'Kavya & Siddharth Rao',
        customerPhone: '+91 99012 44812',
        customerEmail: 'kavya.rao@example.com',
        hallName: 'Emerald Courtyard Lawn',
        eventType: 'Reception',
        daysAhead: 21,
        timeSlot: 'EVENING',
        hallCapacity: 550,
        expectedGuests: 480,
        rentAmount: 215000,
        cateringPackage: 'ROYAL_VEG',
        decorTier: 'BESPOKE_ROYAL',
        advancePaid: 420000,
        bookingStatus: 'CONFIRMED',
        specialRequests: 'Live acoustic sitar quartet setup near colonnade arches.',
      },
      {
        customerName: 'Rohan & Ananya Kulkarni',
        customerPhone: '+91 97411 88320',
        customerEmail: 'rohan.k@example.com',
        hallName: 'Pearl Glass Conservatory',
        eventType: 'Engagement',
        daysAhead: 26,
        timeSlot: 'MORNING',
        hallCapacity: 280,
        expectedGuests: 240,
        rentAmount: 165000,
        cateringPackage: 'ROYAL_VEG',
        decorTier: 'CLASSIC',
        advancePaid: 150000,
        bookingStatus: 'PENDING',
        specialRequests: 'Ivory floral aisle runner and morning filter coffee bar.',
      },
      {
        customerName: 'Nikhil & Shreya Shetty',
        customerPhone: '+91 98804 71209',
        customerEmail: 'shreya.shetty@example.com',
        hallName: 'Saffron Sky Terrace',
        eventType: 'Sangeet',
        daysAhead: 33,
        timeSlot: 'EVENING',
        hallCapacity: 160,
        expectedGuests: 145,
        rentAmount: 115000,
        cateringPackage: 'BESPOKE_BANQUET',
        decorTier: 'HERITAGE_MANDAP',
        advancePaid: 250000,
        bookingStatus: 'CONFIRMED',
        specialRequests: 'LED-free warm lantern perimeter & raised wooden dance stage.',
      },
      {
        customerName: 'Vikramaditya & Tara Nair',
        customerPhone: '+91 96115 30944',
        customerEmail: 'vikram.nair@example.com',
        hallName: 'Royal Darbar Grand Ballroom',
        eventType: 'Reception',
        daysAhead: 45,
        timeSlot: 'FULL_DAY',
        hallCapacity: 850,
        expectedGuests: 810,
        rentAmount: 285000,
        cateringPackage: 'BESPOKE_BANQUET',
        decorTier: 'BESPOKE_ROYAL',
        advancePaid: 1000000,
        bookingStatus: 'CONFIRMED',
        specialRequests: 'Full VIP valet escort and silver-service head table.',
      },
      {
        customerName: 'Pranav & Diya Menon',
        customerPhone: '+91 94480 65123',
        customerEmail: 'diya.menon@example.com',
        hallName: 'Emerald Courtyard Lawn',
        eventType: 'Wedding',
        daysAhead: 52,
        timeSlot: 'FULL_DAY',
        hallCapacity: 500,
        expectedGuests: 420,
        rentAmount: 215000,
        cateringPackage: 'NONE',
        decorTier: 'CLASSIC',
        advancePaid: 0,
        bookingStatus: 'CANCELLED',
        specialRequests: 'Date rescheduled by family.',
      },
      {
        customerName: 'Arjun & Sneha Hegde',
        customerPhone: '+91 99860 11904',
        customerEmail: 'arjun.hegde@example.com',
        hallName: 'Pearl Glass Conservatory',
        eventType: 'Anniversary',
        daysAhead: 18,
        timeSlot: 'EVENING',
        hallCapacity: 220,
        expectedGuests: 180,
        rentAmount: 165000,
        cateringPackage: 'GRAND_FEAST',
        decorTier: 'CLASSIC',
        advancePaid: 200000,
        bookingStatus: 'PENDING',
        specialRequests: '25th anniversary family photo gallery easement in foyer.',
      },
    ];

    const insertBooking = db.prepare(`
      INSERT INTO MarriageHallBookings (
        bookingRef, customerName, customerPhone, customerEmail, hallName, eventType,
        eventDate, timeSlot, hallCapacity, expectedGuests, rentAmount,
        cateringPackage, decorTier, cateringCost, decorCost, gstAmount, totalAmount,
        advancePaid, balanceDue, bookingStatus, specialRequests, createdAt, updatedAt
      ) VALUES (
        @bookingRef, @customerName, @customerPhone, @customerEmail, @hallName, @eventType,
        @eventDate, @timeSlot, @hallCapacity, @expectedGuests, @rentAmount,
        @cateringPackage, @decorTier, @cateringCost, @decorCost, @gstAmount, @totalAmount,
        @advancePaid, @balanceDue, @bookingStatus, @specialRequests, @createdAt, @updatedAt
      )
    `);

    const seedTx = db.transaction(() => {
      seedEntries.forEach((entry, idx) => {
        const pricing = calculatePricingBreakdown({
          rentAmount: entry.rentAmount,
          expectedGuests: entry.expectedGuests,
          cateringPackage: entry.cateringPackage,
          decorTier: entry.decorTier,
          advancePaid: entry.advancePaid,
        });
        insertBooking.run({
          bookingRef: `AUR-2026-${String(1001 + idx)}`,
          customerName: entry.customerName,
          customerPhone: entry.customerPhone,
          customerEmail: entry.customerEmail,
          hallName: entry.hallName,
          eventType: entry.eventType,
          eventDate: addDaysToToday(entry.daysAhead),
          timeSlot: entry.timeSlot,
          hallCapacity: entry.hallCapacity,
          expectedGuests: entry.expectedGuests,
          rentAmount: entry.rentAmount,
          cateringPackage: entry.cateringPackage,
          decorTier: entry.decorTier,
          cateringCost: pricing.cateringCost,
          decorCost: pricing.decorCost,
          gstAmount: pricing.gstAmount,
          totalAmount: pricing.totalAmount,
          advancePaid: entry.advancePaid,
          balanceDue: pricing.balanceDue,
          bookingStatus: entry.bookingStatus,
          specialRequests: entry.specialRequests,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      });
    });

    seedTx();
  }
}

seedInitialData();

function mapHallRow(row: Record<string, unknown>): HallCatalogItem {
  return {
    id: Number(row.id),
    name: String(row.name),
    slug: String(row.slug),
    category: String(row.category),
    maxCapacity: Number(row.maxCapacity),
    baseRent: Number(row.baseRent),
    location: String(row.location),
    parkingSpaces: Number(row.parkingSpaces),
    bridalSuites: Number(row.bridalSuites),
    airConditioned: Boolean(row.airConditioned),
    imageUrl: String(row.imageUrl),
    description: String(row.description),
    amenities: JSON.parse(String(row.amenitiesJson)) as string[],
  };
}

function mapBookingRow(row: Record<string, unknown>): HallBookingDTO {
  return {
    bookingId: Number(row.bookingId),
    bookingRef: String(row.bookingRef),
    customerName: String(row.customerName),
    customerPhone: String(row.customerPhone),
    customerEmail: String(row.customerEmail),
    hallName: String(row.hallName),
    eventType: row.eventType as HallBookingDTO['eventType'],
    eventDate: String(row.eventDate),
    timeSlot: row.timeSlot as TimeSlot,
    hallCapacity: Number(row.hallCapacity),
    expectedGuests: Number(row.expectedGuests),
    rentAmount: Number(row.rentAmount),
    cateringPackage: row.cateringPackage as CateringPackage,
    decorTier: row.decorTier as DecorTier,
    cateringCost: Number(row.cateringCost),
    decorCost: Number(row.decorCost),
    gstAmount: Number(row.gstAmount),
    totalAmount: Number(row.totalAmount),
    advancePaid: Number(row.advancePaid),
    balanceDue: Number(row.balanceDue),
    bookingStatus: row.bookingStatus as BookingStatus,
    specialRequests: String(row.specialRequests ?? ''),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

export const HallRepository = {
  findAll(): HallCatalogItem[] {
    const rows = db.prepare('SELECT * FROM Halls ORDER BY maxCapacity DESC').all() as Array<
      Record<string, unknown>
    >;
    return rows.map(mapHallRow);
  },
  findByNameIgnoreCase(hallName: string): HallCatalogItem | null {
    const row = db
      .prepare('SELECT * FROM Halls WHERE LOWER(name) = LOWER(?)')
      .get(hallName.trim()) as Record<string, unknown> | undefined;
    return row ? mapHallRow(row) : null;
  },
};

export const MarriageHallRepository = {
  findAll(): HallBookingDTO[] {
    const rows = db
      .prepare('SELECT * FROM MarriageHallBookings ORDER BY eventDate ASC, bookingId DESC')
      .all() as Array<Record<string, unknown>>;
    return rows.map(mapBookingRow);
  },

  findById(bookingId: number): HallBookingDTO | null {
    const row = db
      .prepare('SELECT * FROM MarriageHallBookings WHERE bookingId = ?')
      .get(bookingId) as Record<string, unknown> | undefined;
    return row ? mapBookingRow(row) : null;
  },

  findByEventDateBetween(start: string, end: string): HallBookingDTO[] {
    const rows = db
      .prepare(
        'SELECT * FROM MarriageHallBookings WHERE eventDate BETWEEN ? AND ? ORDER BY eventDate ASC, bookingId DESC'
      )
      .all(start, end) as Array<Record<string, unknown>>;
    return rows.map(mapBookingRow);
  },

  findByHallCapacityGreaterThanEqual(minCapacity: number): HallBookingDTO[] {
    const rows = db
      .prepare(
        'SELECT * FROM MarriageHallBookings WHERE hallCapacity >= ? ORDER BY hallCapacity DESC, eventDate ASC'
      )
      .all(minCapacity) as Array<Record<string, unknown>>;
    return rows.map(mapBookingRow);
  },

  findByBookingStatusIgnoreCase(status: string): HallBookingDTO[] {
    const rows = db
      .prepare(
        'SELECT * FROM MarriageHallBookings WHERE LOWER(bookingStatus) = LOWER(?) ORDER BY eventDate ASC, bookingId DESC'
      )
      .all(status.trim()) as Array<Record<string, unknown>>;
    return rows.map(mapBookingRow);
  },

  findByMonthAndOptionalHall(monthPrefix: string, hallName?: string): HallBookingDTO[] {
    if (hallName && hallName.trim() !== '' && hallName !== 'ALL') {
      const rows = db
        .prepare(
          'SELECT * FROM MarriageHallBookings WHERE eventDate LIKE ? AND LOWER(hallName) = LOWER(?) AND bookingStatus != ? ORDER BY eventDate ASC'
        )
        .all(`${monthPrefix}%`, hallName.trim(), 'CANCELLED') as Array<Record<string, unknown>>;
      return rows.map(mapBookingRow);
    }
    const rows = db
      .prepare(
        'SELECT * FROM MarriageHallBookings WHERE eventDate LIKE ? AND bookingStatus != ? ORDER BY eventDate ASC'
      )
      .all(`${monthPrefix}%`, 'CANCELLED') as Array<Record<string, unknown>>;
    return rows.map(mapBookingRow);
  },

  findConflict(params: {
    hallName: string;
    eventDate: string;
    timeSlot: TimeSlot;
    excludeBookingId?: number;
  }): ConflictInfo | null {
    const rows = db
      .prepare(
        `SELECT bookingId, bookingRef, customerName, hallName, eventDate, timeSlot, bookingStatus
         FROM MarriageHallBookings
         WHERE LOWER(hallName) = LOWER(?)
           AND eventDate = ?
           AND bookingStatus != 'CANCELLED'
           AND (? IS NULL OR bookingId != ?)`
      )
      .all(
        params.hallName.trim(),
        params.eventDate,
        params.excludeBookingId ?? null,
        params.excludeBookingId ?? null
      ) as Array<Record<string, unknown>>;

    for (const row of rows) {
      const existingSlot = row.timeSlot as TimeSlot;
      if (slotsOverlap(params.timeSlot, existingSlot)) {
        return {
          bookingId: Number(row.bookingId),
          bookingRef: String(row.bookingRef),
          customerName: String(row.customerName),
          hallName: String(row.hallName),
          eventDate: String(row.eventDate),
          timeSlot: existingSlot,
          bookingStatus: row.bookingStatus as BookingStatus,
        };
      }
    }
    return null;
  },

  create(payload: NormalizedBookingPayload): HallBookingDTO {
    const nowIso = new Date().toISOString();
    const nextNumRow = db
      .prepare('SELECT COALESCE(MAX(bookingId), 0) + 1001 as nextNum FROM MarriageHallBookings')
      .get() as { nextNum: number };
    const bookingRef = `AUR-${new Date().getFullYear()}-${nextNumRow.nextNum}`;

    const info = db
      .prepare(
        `INSERT INTO MarriageHallBookings (
          bookingRef, customerName, customerPhone, customerEmail, hallName, eventType,
          eventDate, timeSlot, hallCapacity, expectedGuests, rentAmount,
          cateringPackage, decorTier, cateringCost, decorCost, gstAmount, totalAmount,
          advancePaid, balanceDue, bookingStatus, specialRequests, createdAt, updatedAt
        ) VALUES (
          @bookingRef, @customerName, @customerPhone, @customerEmail, @hallName, @eventType,
          @eventDate, @timeSlot, @hallCapacity, @expectedGuests, @rentAmount,
          @cateringPackage, @decorTier, @cateringCost, @decorCost, @gstAmount, @totalAmount,
          @advancePaid, @balanceDue, @bookingStatus, @specialRequests, @createdAt, @updatedAt
        )`
      )
      .run({
        bookingRef,
        ...payload,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

    return this.findById(Number(info.lastInsertRowid))!;
  },

  update(bookingId: number, payload: NormalizedBookingPayload): HallBookingDTO | null {
    const existing = this.findById(bookingId);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE MarriageHallBookings SET
        customerName = @customerName,
        customerPhone = @customerPhone,
        customerEmail = @customerEmail,
        hallName = @hallName,
        eventType = @eventType,
        eventDate = @eventDate,
        timeSlot = @timeSlot,
        hallCapacity = @hallCapacity,
        expectedGuests = @expectedGuests,
        rentAmount = @rentAmount,
        cateringPackage = @cateringPackage,
        decorTier = @decorTier,
        cateringCost = @cateringCost,
        decorCost = @decorCost,
        gstAmount = @gstAmount,
        totalAmount = @totalAmount,
        advancePaid = @advancePaid,
        balanceDue = @balanceDue,
        bookingStatus = @bookingStatus,
        specialRequests = @specialRequests,
        updatedAt = @updatedAt
       WHERE bookingId = @bookingId`
    ).run({
      bookingId,
      ...payload,
      updatedAt: nowIso,
    });

    return this.findById(bookingId);
  },

  recordPayment(bookingId: number, amount: number): HallBookingDTO | null {
    const existing = this.findById(bookingId);
    if (!existing) return null;

    const newAdvance = Math.min(existing.totalAmount, existing.advancePaid + amount);
    const newBalance = Math.max(0, existing.totalAmount - newAdvance);
    const nowIso = new Date().toISOString();

    db.prepare(
      `UPDATE MarriageHallBookings SET advancePaid = ?, balanceDue = ?, updatedAt = ? WHERE bookingId = ?`
    ).run(newAdvance, newBalance, nowIso, bookingId);

    return this.findById(bookingId);
  },

  deleteById(bookingId: number): boolean {
    const info = db.prepare('DELETE FROM MarriageHallBookings WHERE bookingId = ?').run(bookingId);
    return info.changes > 0;
  },

  getAnalyticsSummary(): BookingAnalyticsSummary {
    const today = getTodayIsoDate();
    const in30Days = addDaysToToday(30);
    const all = this.findAll();
    let confirmedCount = 0;
    let pendingCount = 0;
    let cancelledCount = 0;
    let confirmedRevenue = 0;
    let pendingReceivables = 0;
    let collectedAdvances = 0;
    let totalCap = 0;
    let upcomingWithin30Days = 0;

    for (const b of all) {
      totalCap += b.hallCapacity;
      if (b.bookingStatus === 'CONFIRMED') {
        confirmedCount++;
        confirmedRevenue += b.totalAmount;
        pendingReceivables += b.balanceDue;
        collectedAdvances += b.advancePaid;
      } else if (b.bookingStatus === 'PENDING') {
        pendingCount++;
        pendingReceivables += b.balanceDue;
        collectedAdvances += b.advancePaid;
      } else {
        cancelledCount++;
      }

      if (b.bookingStatus !== 'CANCELLED' && b.eventDate >= today && b.eventDate <= in30Days) {
        upcomingWithin30Days++;
      }
    }

    return {
      totalBookings: all.length,
      confirmedCount,
      pendingCount,
      cancelledCount,
      confirmedRevenue,
      pendingReceivables,
      collectedAdvances,
      averageCapacity: all.length > 0 ? Math.round(totalCap / all.length) : 0,
      upcomingWithin30Days,
    };
  },
};
