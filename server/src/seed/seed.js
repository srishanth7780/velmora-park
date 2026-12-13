import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import {
  User,
  Venue,
  Event,
  Section,
  Seat,
  SeatHold,
  Order,
  Ticket,
  ImportJob,
  AuditLog,
} from '../models/index.js';
import { VELMORA_SECTIONS, computeSectionMeta, computeSeatPosition } from '../utils/stadiumGeometry.js';
import { signTicketQrPayload } from '../utils/qrSigner.js';
import { generateSampleAssets } from './generateSampleCsv.js';

const DEMO_USERS = [
  {
    name: 'Elena Vance (Admin)',
    email: 'admin@velmora.park',
    passwordHash: 'Admin@2027!',
    role: 'admin',
    phone: '+44 20 7946 0100',
  },
  {
    name: 'Marcus Reid (Venue Manager)',
    email: 'manager@velmora.park',
    passwordHash: 'Manager@2027!',
    role: 'venue_manager',
    phone: '+44 20 7946 0101',
  },
  {
    name: 'Priya Nair (Gate Staff)',
    email: 'gate@velmora.park',
    passwordHash: 'Gate@2027!',
    role: 'gate_staff',
    phone: '+44 20 7946 0102',
  },
  {
    name: 'Liam Brooks (Fan)',
    email: 'fan@velmora.park',
    passwordHash: 'Fan@2027!',
    role: 'fan',
    phone: '+44 20 7946 0103',
  },
  {
    name: 'Maya Chen (Fan 2)',
    email: 'fan2@velmora.park',
    passwordHash: 'Fan@2027!',
    role: 'fan',
    phone: '+44 20 7946 0104',
  },
];

// Deterministic pseudo-random helper so seeded occupancy looks authentic and repeatable
function seededHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

async function seed() {
  console.log('Starting Velmora Park database seed...');
  await connectDB();

  // Clear existing collections for clean repeatable seed
  await Promise.all([
    User.deleteMany({}),
    Venue.deleteMany({}),
    Event.deleteMany({}),
    Section.deleteMany({}),
    Seat.deleteMany({}),
    SeatHold.deleteMany({}),
    Order.deleteMany({}),
    Ticket.deleteMany({}),
    ImportJob.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);

  // 1. Seed Demo Users (triggers Mongoose 9 async bcryptjs >=12 pre-save hook)
  const users = {};
  for (const u of DEMO_USERS) {
    const doc = await User.create(u);
    users[u.role === 'fan' && u.email === 'fan2@velmora.park' ? 'fan2' : u.role] = doc;
  }
  console.log(`Seeded ${DEMO_USERS.length} demo accounts (admin, venue_manager, gate_staff, fan, fan2).`);

  // 2. Seed Velmora Park Venue
  const venue = await Venue.create({
    name: 'Velmora Park',
    slug: 'velmora-park',
    city: 'Velmora',
    country: 'United Kingdom',
    capacity: 42000,
    pitchDimensions: { lengthMeters: 105, widthMeters: 68 },
    model3dAssetPath: 'velmora-preview.glb',
    description: 'Flagship dark-obsidian LED architectural stadium featuring 360-degree eye-level POV ticketing.',
  });

  // 3. Seed Flagship Match + Secondary Fixture
  const flagshipKickoff = new Date('2027-03-13T15:00:00.000Z');
  const flagshipEvent = await Event.create({
    venueId: venue._id,
    venueName: venue.name,
    title: 'Velmora City v Greenhaven',
    slug: 'velmora-city-v-greenhaven-2027-03-13',
    category: 'football',
    homeTeam: 'Velmora City',
    awayTeam: 'Greenhaven',
    competition: 'Velmora Premier League · Matchweek 29',
    kickoffAt: flagshipKickoff,
    gatesOpenAt: new Date(flagshipKickoff.getTime() - 2 * 60 * 60 * 1000),
    refundCutoffHours: 24,
    status: 'on_sale',
    currency: 'INR',
    tags: ['velmora', 'greenhaven', 'derby', 'football', 'flagship', 'kestrel'],
    createdBy: users.admin._id,
  });

  const secondaryKickoff = new Date('2027-04-03T19:30:00.000Z');
  await Event.create({
    venueId: venue._id,
    venueName: venue.name,
    title: 'Velmora City v Northbridge Athletic',
    slug: 'velmora-city-v-northbridge-2027-04-03',
    category: 'football',
    homeTeam: 'Velmora City',
    awayTeam: 'Northbridge Athletic',
    competition: 'Continental Floodlight Cup · Quarter-Final',
    kickoffAt: secondaryKickoff,
    gatesOpenAt: new Date(secondaryKickoff.getTime() - 2 * 60 * 60 * 1000),
    refundCutoffHours: 24,
    status: 'on_sale',
    currency: 'INR',
    tags: ['velmora', 'northbridge', 'cup', 'night-match'],
    createdBy: users.venue_manager._id,
  });

  // 4. Seed all 24 3D Stadium Sections for flagship match
  const sectionDocs = await Section.insertMany(
    VELMORA_SECTIONS.map((spec) => ({
      ...computeSectionMeta(spec),
      eventId: flagshipEvent._id,
      venueId: venue._id,
    }))
  );
  const sectionByCode = new Map(sectionDocs.map((s) => [s.code, s]));

  // 5. Generate ~4,500 realistic 3D seats across all 24 sections (keeping 113-H-15 guaranteed available!)
  const seatBulkDocs = [];
  const preSoldCandidates = [];

  for (const spec of VELMORA_SECTIONS) {
    const secDoc = sectionByCode.get(spec.code);
    for (let r = 0; r < spec.rows; r += 1) {
      for (let s = 0; s < spec.seatsPerRow; s += 1) {
        const pos = computeSeatPosition(spec, r, s);
        const seatKey = `${spec.code}-${pos.row}-${pos.seatNumber}`;

        // Guarantee Section 113 Row H Seat 15 & neighbors are available for immediate showcase
        const isShowcaseSeat =
          spec.code === '113' && pos.row === 'H' && pos.seatNumber >= 13 && pos.seatNumber <= 17;

        // Realistic ~16% pre-sold occupancy across bowl (Section 113 stays at ~187 available seats out of 220)
        const rnd = seededHash(`${spec.code}:${pos.row}:${pos.seatNumber}`);
        let status = 'available';
        if (!isShowcaseSeat && rnd < 0.15) {
          status = 'sold';
        }

        const seatDoc = {
          _id: new mongoose.Types.ObjectId(),
          eventId: flagshipEvent._id,
          sectionId: secDoc._id,
          sectionCode: spec.code,
          sectionName: spec.name,
          stand: spec.stand,
          tier: spec.tier,
          row: pos.row,
          rowIndex: pos.rowIndex,
          seatNumber: pos.seatNumber,
          seatKey,
          status,
          price: pos.price,
          aisle: pos.aisle,
          accessible: pos.accessible,
          sightlineScore: pos.sightlineScore,
          coords3D: pos.coords3D,
          povCamera: pos.povCamera,
          lookAt: pos.lookAt,
        };

        seatBulkDocs.push(seatDoc);
        if (status === 'sold') {
          preSoldCandidates.push(seatDoc);
        }
      }
    }
  }

  await Seat.insertMany(seatBulkDocs, { ordered: false });
  console.log(`Seeded ${seatBulkDocs.length} 3D stadium seats across 24 sections (including 110 Kestrel Corner & 113-H-15).`);

  // 6. Create realistic historical Orders & HMAC-signed Tickets so Analytics & My Tickets are populated immediately
  const ordersToInsert = [];
  const ticketsToInsert = [];
  const seatOrderLinks = [];

  // Group pre-sold seats into realistic 2-seat and 3-seat orders spanning the past 24 hours
  let idx = 0;
  let orderCounter = 1;
  while (idx < preSoldCandidates.length) {
    const groupSize = Math.min((orderCounter % 3) + 1, preSoldCandidates.length - idx);
    const chunk = preSoldCandidates.slice(idx, idx + groupSize);
    idx += groupSize;

    // Assign first 2 orders to demo fan account so "My Tickets" immediately shows downloadable QR e-tickets!
    const buyer = orderCounter <= 2 ? users.fan : users.fan2;
    const orderId = new mongoose.Types.ObjectId();
    const orderNumber = `VLM-SEED-${String(orderCounter).padStart(4, '0')}`;
    const createdOffsetHours = (orderCounter % 18) + 1;
    const createdAt = new Date(Date.now() - createdOffsetHours * 60 * 60 * 1000);

    const items = chunk.map((seat) => ({
      seatId: seat._id,
      seatKey: seat.seatKey,
      sectionCode: seat.sectionCode,
      sectionName: seat.sectionName,
      tier: seat.tier,
      row: seat.row,
      seatNumber: seat.seatNumber,
      price: seat.price,
    }));

    const subtotal = items.reduce((sum, i) => sum + i.price, 0);
    const serviceFee = Number((subtotal * 0.08).toFixed(2));
    const totalAmount = Number((subtotal + serviceFee).toFixed(2));

    const ticketIds = [];
    for (const item of items) {
      const ticketId = new mongoose.Types.ObjectId();
      const ticketCode = `VP-${item.sectionCode}-${item.row}${item.seatNumber}-${crypto
        .randomBytes(3)
        .toString('hex')
        .toUpperCase()}`;
      const { qrPayload, qrSignature } = signTicketQrPayload({
        ticketCode,
        eventId: flagshipEvent._id,
        seatKey: item.seatKey,
        userId: buyer._id,
        orderNumber,
      });

      ticketIds.push(ticketId);
      ticketsToInsert.push({
        _id: ticketId,
        ticketCode,
        orderId,
        userId: buyer._id,
        eventId: flagshipEvent._id,
        seatId: item.seatId,
        seatKey: item.seatKey,
        sectionCode: item.sectionCode,
        sectionName: item.sectionName,
        tier: item.tier,
        row: item.row,
        seatNumber: item.seatNumber,
        price: item.price,
        qrPayload,
        qrSignature,
        pdfStatus: 'pending',
        status: 'valid',
        createdAt,
        updatedAt: createdAt,
      });

      seatOrderLinks.push({
        updateOne: {
          filter: { _id: item.seatId },
          update: { $set: { orderId } },
        },
      });
    }

    ordersToInsert.push({
      _id: orderId,
      orderNumber,
      userId: buyer._id,
      eventId: flagshipEvent._id,
      idempotencyKey: `seed-idem-${orderCounter}`,
      items,
      subtotal,
      serviceFee,
      totalAmount,
      currency: 'INR',
      paymentMethod: { brand: orderCounter % 2 === 0 ? 'Mastercard' : 'Visa', last4: orderCounter % 2 === 0 ? '8812' : '4242' },
      status: 'confirmed',
      ticketIds,
      createdAt,
      updatedAt: createdAt,
    });

    orderCounter += 1;
  }

  await Promise.all([
    Order.insertMany(ordersToInsert, { ordered: false }),
    Ticket.insertMany(ticketsToInsert, { ordered: false }),
    Seat.bulkWrite(seatOrderLinks, { ordered: false }),
    Event.updateOne(
      { _id: flagshipEvent._id },
      { $set: { totalSeats: seatBulkDocs.length, soldCount: preSoldCandidates.length } }
    ),
  ]);

  await AuditLog.create({
    action: 'SYSTEM_SEED_COMPLETED',
    severity: 'info',
    actorId: users.admin._id,
    actorRole: 'admin',
    actorEmail: users.admin.email,
    resourceType: 'Event',
    resourceId: String(flagshipEvent._id),
    metadata: {
      venue: venue.name,
      sections: sectionDocs.length,
      seats: seatBulkDocs.length,
      seededOrders: ordersToInsert.length,
      seededTickets: ticketsToInsert.length,
    },
  });

  // 7. Generate sample 10,000-seat CSV manifest & binary .glb asset on disk
  const assetInfo = await generateSampleAssets();

  console.log('\n================================================================');
  console.log('VELMORA PARK SEED COMPLETE');
  console.log('================================================================');
  console.log(`Flagship Event ID : ${flagshipEvent._id}`);
  console.log(`Match             : ${flagshipEvent.title} (13 Mar 2027 · 15:00 UTC)`);
  console.log(`Total 3D Seats    : ${seatBulkDocs.length} (${preSoldCandidates.length} sold, ${seatBulkDocs.length - preSoldCandidates.length} available)`);
  console.log(`Sample 10k CSV    : ${assetInfo.csvPath}`);
  console.log(`Sample 3D .glb    : ${assetInfo.glbPath}`);
  console.log('\nDemo Accounts:');
  console.log('  Admin         : admin@velmora.park   / Admin@2027!');
  console.log('  Venue Manager : manager@velmora.park / Manager@2027!');
  console.log('  Gate Staff    : gate@velmora.park    / Gate@2027!');
  console.log('  Fan           : fan@velmora.park     / Fan@2027!');
  console.log('================================================================\n');

  await disconnectDB();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
