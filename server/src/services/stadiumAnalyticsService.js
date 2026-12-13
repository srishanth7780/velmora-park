import mongoose from 'mongoose';
import { Event, Section, Seat, Order, SeatHold } from '../models/index.js';
import { AppError } from '../utils/AppError.js';

/**
 * Aggregation Pipeline #1: 3D Stadium Bowl Overview
 * Single `$facet` query returning:
 * - Tier summary (`Lower`, `Club`, `Upper` starting prices & live availability)
 * - Per-section stats (`113`, `Kestrel Stand · Lower Tier`, availableCount, minPrice, maxPrice, occupancyPct)
 * - Overall event capacity & sell-through percentage
 */
export async function getStadiumOverview(eventId) {
  const eventObjectId = new mongoose.Types.ObjectId(eventId);
  const now = new Date();

  const [event, sections, facetResult] = await Promise.all([
    Event.findById(eventObjectId)
      .populate('venueId', 'name city country capacity pitchDimensions model3dAssetPath')
      .lean(),
    Section.find({ eventId: eventObjectId }).sort({ tier: 1, code: 1 }).lean(),
    Seat.aggregate([
      { $match: { eventId: eventObjectId } },
      {
        // Compute live effective status (expired holds count as available immediately)
        $addFields: {
          effectiveStatus: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status', 'held'] },
                  { $ne: ['$holdExpiresAt', null] },
                  { $lte: ['$holdExpiresAt', now] },
                ],
              },
              'available',
              '$status',
            ],
          },
        },
      },
      {
        $facet: {
          tierSummary: [
            {
              $group: {
                _id: '$tier',
                totalSeats: { $sum: 1 },
                availableCount: {
                  $sum: { $cond: [{ $eq: ['$effectiveStatus', 'available'] }, 1, 0] },
                },
                heldCount: {
                  $sum: { $cond: [{ $eq: ['$effectiveStatus', 'held'] }, 1, 0] },
                },
                soldCount: {
                  $sum: { $cond: [{ $eq: ['$effectiveStatus', 'sold'] }, 1, 0] },
                },
                minAvailablePrice: {
                  $min: {
                    $cond: [{ $eq: ['$effectiveStatus', 'available'] }, '$price', null],
                  },
                },
                minPrice: { $min: '$price' },
                maxPrice: { $max: '$price' },
              },
            },
            {
              $project: {
                _id: 0,
                tier: '$_id',
                label: {
                  $switch: {
                    branches: [
                      { case: { $eq: ['$_id', 'Lower'] }, then: 'Lower Tier' },
                      { case: { $eq: ['$_id', 'Club'] }, then: 'Club Seat' },
                      { case: { $eq: ['$_id', 'Upper'] }, then: 'Upper Tier' },
                    ],
                    default: '$_id',
                  },
                },
                totalSeats: 1,
                availableCount: 1,
                heldCount: 1,
                soldCount: 1,
                startingPrice: { $ifNull: ['$minAvailablePrice', '$minPrice'] },
                maxPrice: 1,
                occupancyPct: {
                  $cond: [
                    { $gt: ['$totalSeats', 0] },
                    { $round: [{ $multiply: [{ $divide: ['$soldCount', '$totalSeats'] }, 100] }, 1] },
                    0,
                  ],
                },
              },
            },
            { $sort: { startingPrice: 1 } },
          ],
          sectionStats: [
            {
              $group: {
                _id: '$sectionCode',
                sectionName: { $first: '$sectionName' },
                stand: { $first: '$stand' },
                tier: { $first: '$tier' },
                totalCount: { $sum: 1 },
                availableCount: {
                  $sum: { $cond: [{ $eq: ['$effectiveStatus', 'available'] }, 1, 0] },
                },
                heldCount: {
                  $sum: { $cond: [{ $eq: ['$effectiveStatus', 'held'] }, 1, 0] },
                },
                soldCount: {
                  $sum: { $cond: [{ $eq: ['$effectiveStatus', 'sold'] }, 1, 0] },
                },
                minAvailablePrice: {
                  $min: {
                    $cond: [{ $eq: ['$effectiveStatus', 'available'] }, '$price', null],
                  },
                },
                minPrice: { $min: '$price' },
                maxPrice: { $max: '$price' },
                avgSightline: { $avg: '$sightlineScore' },
              },
            },
            {
              $project: {
                _id: 0,
                sectionCode: '$_id',
                sectionName: 1,
                stand: 1,
                tier: 1,
                totalCount: 1,
                availableCount: 1,
                heldCount: 1,
                soldCount: 1,
                minPrice: { $ifNull: ['$minAvailablePrice', '$minPrice'] },
                maxPrice: 1,
                avgSightline: { $round: ['$avgSightline', 1] },
                occupancyPct: {
                  $cond: [
                    { $gt: ['$totalCount', 0] },
                    { $round: [{ $multiply: [{ $divide: ['$soldCount', '$totalCount'] }, 100] }, 1] },
                    0,
                  ],
                },
              },
            },
            { $sort: { sectionCode: 1 } },
          ],
          overall: [
            {
              $group: {
                _id: null,
                totalCapacity: { $sum: 1 },
                availableSeats: {
                  $sum: { $cond: [{ $eq: ['$effectiveStatus', 'available'] }, 1, 0] },
                },
                heldSeats: {
                  $sum: { $cond: [{ $eq: ['$effectiveStatus', 'held'] }, 1, 0] },
                },
                soldSeats: {
                  $sum: { $cond: [{ $eq: ['$effectiveStatus', 'sold'] }, 1, 0] },
                },
                startingPrice: { $min: '$price' },
              },
            },
            {
              $project: {
                _id: 0,
                totalCapacity: 1,
                availableSeats: 1,
                heldSeats: 1,
                soldSeats: 1,
                startingPrice: 1,
                sellThroughPct: {
                  $cond: [
                    { $gt: ['$totalCapacity', 0] },
                    { $round: [{ $multiply: [{ $divide: ['$soldSeats', '$totalCapacity'] }, 100] }, 1] },
                    0,
                  ],
                },
              },
            },
          ],
        },
      },
    ]),
  ]);

  if (!event) {
    throw new AppError('Event not found.', 404, 'EVENT_NOT_FOUND');
  }

  const facet = facetResult[0] || { tierSummary: [], sectionStats: [], overall: [] };
  const statsByCode = new Map(facet.sectionStats.map((s) => [s.sectionCode, s]));

  // Merge live aggregated seat stats onto all 24 3D stadium sections
  const mergedSections = sections.map((sec) => {
    const live = statsByCode.get(sec.code);
    return {
      sectionCode: sec.code,
      name: sec.name,
      stand: sec.stand,
      tier: sec.tier,
      startDeg: sec.startDeg,
      endDeg: sec.endDeg,
      geometry: sec.geometry,
      totalCount: live?.totalCount ?? 0,
      availableCount: live?.availableCount ?? 0,
      heldCount: live?.heldCount ?? 0,
      soldCount: live?.soldCount ?? 0,
      minPrice: live?.minPrice ?? sec.basePrice,
      maxPrice: live?.maxPrice ?? sec.basePrice,
      avgSightline: live?.avgSightline ?? 85,
      occupancyPct: live?.occupancyPct ?? 0,
    };
  });

  // Order tiers cleanly: Lower, Club, Upper
  const tierRank = { Lower: 1, Club: 2, Upper: 3 };
  const tiers = [...facet.tierSummary].sort((a, b) => (tierRank[a.tier] || 9) - (tierRank[b.tier] || 9));

  return {
    event,
    overall: facet.overall[0] || {
      totalCapacity: 0,
      availableSeats: 0,
      heldSeats: 0,
      soldSeats: 0,
      startingPrice: 0,
      sellThroughPct: 0,
    },
    tiers,
    sections: mergedSections,
  };
}

/**
 * Aggregation Pipeline #2: Box-Office Revenue, Occupancy Heatmap & Demand Analytics
 * Uses `$match`, `$facet`, `$unwind`, `$group`, `$bucket`, `$lookup`, `$project`, `$sort`.
 */
export async function getBoxOfficeAnalytics(eventId) {
  const eventObjectId = new mongoose.Types.ObjectId(eventId);
  const event = await Event.findById(eventObjectId).select('title kickoffAt venueName currency totalSeats soldCount').lean();
  if (!event) {
    throw new AppError('Event not found.', 404, 'EVENT_NOT_FOUND');
  }

  const [orderFacet, seatFacet, holdStats] = await Promise.all([
    Order.aggregate([
      { $match: { eventId: eventObjectId } },
      {
        $facet: {
          kpis: [
            {
              $group: {
                _id: '$status',
                orderCount: { $sum: 1 },
                revenue: { $sum: '$totalAmount' },
                subtotal: { $sum: '$subtotal' },
                serviceFees: { $sum: '$serviceFee' },
                tickets: { $sum: { $size: '$items' } },
                avgOrderValue: { $avg: '$totalAmount' },
              },
            },
          ],
          revenueByTier: [
            { $match: { status: 'confirmed' } },
            { $unwind: '$items' },
            {
              $group: {
                _id: '$items.tier',
                revenue: { $sum: '$items.price' },
                ticketsSold: { $sum: 1 },
                avgTicketPrice: { $avg: '$items.price' },
              },
            },
            {
              $project: {
                _id: 0,
                tier: '$_id',
                revenue: { $round: ['$revenue', 2] },
                ticketsSold: 1,
                avgTicketPrice: { $round: ['$avgTicketPrice', 2] },
              },
            },
            { $sort: { revenue: -1 } },
          ],
          revenueBySection: [
            { $match: { status: 'confirmed' } },
            { $unwind: '$items' },
            {
              $group: {
                _id: '$items.sectionCode',
                sectionName: { $first: '$items.sectionName' },
                tier: { $first: '$items.tier' },
                revenue: { $sum: '$items.price' },
                ticketsSold: { $sum: 1 },
              },
            },
            {
              $project: {
                _id: 0,
                sectionCode: '$_id',
                sectionName: 1,
                tier: 1,
                revenue: { $round: ['$revenue', 2] },
                ticketsSold: 1,
              },
            },
            { $sort: { revenue: -1 } },
            { $limit: 12 },
          ],
          hourlyVelocity: [
            { $match: { status: 'confirmed' } },
            {
              $group: {
                _id: {
                  $dateToString: { format: '%Y-%m-%d %H:00', date: '$createdAt' },
                },
                orders: { $sum: 1 },
                tickets: { $sum: { $size: '$items' } },
                revenue: { $sum: '$totalAmount' },
              },
            },
            {
              $project: {
                _id: 0,
                hourBucket: '$_id',
                orders: 1,
                tickets: 1,
                revenue: { $round: ['$revenue', 2] },
              },
            },
            { $sort: { hourBucket: 1 } },
          ],
        },
      },
    ]),

    Seat.aggregate([
      { $match: { eventId: eventObjectId } },
      {
        $facet: {
          priceBuckets: [
            {
              $bucket: {
                groupBy: '$price',
                boundaries: [0, 50, 75, 100, 140, 200, 500],
                default: '500+',
                output: {
                  totalSeats: { $sum: 1 },
                  soldSeats: { $sum: { $cond: [{ $eq: ['$status', 'sold'] }, 1, 0] } },
                  availableSeats: { $sum: { $cond: [{ $eq: ['$status', 'available'] }, 1, 0] } },
                  avgSightline: { $avg: '$sightlineScore' },
                },
              },
            },
            {
              $project: {
                _id: 0,
                bucketMin: '$_id',
                totalSeats: 1,
                soldSeats: 1,
                availableSeats: 1,
                avgSightline: { $round: ['$avgSightline', 1] },
              },
            },
          ],
          occupancyHeatmap: [
            {
              $group: {
                _id: '$sectionCode',
                sectionName: { $first: '$sectionName' },
                tier: { $first: '$tier' },
                total: { $sum: 1 },
                sold: { $sum: { $cond: [{ $eq: ['$status', 'sold'] }, 1, 0] } },
                held: { $sum: { $cond: [{ $eq: ['$status', 'held'] }, 1, 0] } },
                available: { $sum: { $cond: [{ $eq: ['$status', 'available'] }, 1, 0] } },
              },
            },
            {
              $project: {
                _id: 0,
                sectionCode: '$_id',
                sectionName: 1,
                tier: 1,
                total: 1,
                sold: 1,
                held: 1,
                available: 1,
                occupancyPct: {
                  $cond: [
                    { $gt: ['$total', 0] },
                    { $round: [{ $multiply: [{ $divide: ['$sold', '$total'] }, 100] }, 1] },
                    0,
                  ],
                },
              },
            },
            { $sort: { occupancyPct: -1, sectionCode: 1 } },
          ],
        },
      },
    ]),

    SeatHold.aggregate([
      { $match: { eventId: eventObjectId } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          seatCount: { $sum: { $size: '$seatIds' } },
        },
      },
    ]),
  ]);

  const orderData = orderFacet[0] || { kpis: [], revenueByTier: [], revenueBySection: [], hourlyVelocity: [] };
  const seatData = seatFacet[0] || { priceBuckets: [], occupancyHeatmap: [] };

  const confirmedKpi = orderData.kpis.find((k) => k._id === 'confirmed') || {
    orderCount: 0,
    revenue: 0,
    subtotal: 0,
    serviceFees: 0,
    tickets: 0,
    avgOrderValue: 0,
  };
  const refundedKpi = orderData.kpis.find((k) => k._id === 'refunded') || {
    orderCount: 0,
    revenue: 0,
    tickets: 0,
  };

  const holdMap = Object.fromEntries(holdStats.map((h) => [h._id, h.count]));
  const convertedHolds = confirmedKpi.orderCount;
  const abandonedHolds = (holdMap.expired || 0) + (holdMap.released || 0);
  const activeHolds = holdMap.active || 0;
  const totalHoldFunnel = convertedHolds + abandonedHolds + activeHolds;

  return {
    event,
    summary: {
      grossRevenue: Number(confirmedKpi.revenue.toFixed(2)),
      netTicketRevenue: Number(confirmedKpi.subtotal.toFixed(2)),
      serviceFeeRevenue: Number(confirmedKpi.serviceFees.toFixed(2)),
      refundedRevenue: Number(refundedKpi.revenue.toFixed(2)),
      confirmedOrders: confirmedKpi.orderCount,
      refundedOrders: refundedKpi.orderCount,
      ticketsSold: confirmedKpi.tickets,
      averageOrderValue: Number((confirmedKpi.avgOrderValue || 0).toFixed(2)),
      activeHolds,
      abandonedHolds,
      holdAbandonmentRatePct:
        totalHoldFunnel > 0 ? Number(((abandonedHolds / totalHoldFunnel) * 100).toFixed(1)) : 0,
      conversionRatePct:
        totalHoldFunnel > 0 ? Number(((convertedHolds / totalHoldFunnel) * 100).toFixed(1)) : 0,
    },
    revenueByTier: orderData.revenueByTier,
    revenueBySection: orderData.revenueBySection,
    hourlyVelocity: orderData.hourlyVelocity,
    priceBuckets: seatData.priceBuckets,
    occupancyHeatmap: seatData.occupancyHeatmap,
  };
}
