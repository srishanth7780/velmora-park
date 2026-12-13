/**
 * Deterministic 3D cylindrical/elliptical stadium bowl geometry generator for Velmora Park.
 * Pitch center is at (0, 0, 0). Pitch spans X: [-52, 52], Z: [-34, 34].
 * Angle theta = 0 lies along +Z (South/Kestrel Stand), increasing counter-clockwise around Y.
 */

export const VELMORA_SECTIONS = [
  // Lower Tier (16 sections ringing the full 360° bowl)
  { code: '101', name: 'North Gate · Lower Tier', stand: 'North Stand', tier: 'Lower', startDeg: 158, endDeg: 180, basePrice: 54, rows: 10, seatsPerRow: 18 },
  { code: '102', name: 'North Central West · Lower Tier', stand: 'North Stand', tier: 'Lower', startDeg: 180, endDeg: 202, basePrice: 58, rows: 10, seatsPerRow: 18 },
  { code: '103', name: 'North Central East · Lower Tier', stand: 'North Stand', tier: 'Lower', startDeg: 202, endDeg: 225, basePrice: 60, rows: 10, seatsPerRow: 18 },
  { code: '104', name: 'North Corner · Lower Tier', stand: 'North-East Corner', tier: 'Lower', startDeg: 225, endDeg: 248, basePrice: 56, rows: 10, seatsPerRow: 16 },
  { code: '105', name: 'East Wing North · Lower Tier', stand: 'East Stand', tier: 'Lower', startDeg: 248, endDeg: 270, basePrice: 66, rows: 10, seatsPerRow: 18 },
  { code: '106', name: 'East Midfield · Lower Tier', stand: 'East Stand', tier: 'Lower', startDeg: 270, endDeg: 292, basePrice: 74, rows: 10, seatsPerRow: 18 },
  { code: '107', name: 'East Wing South · Lower Tier', stand: 'East Stand', tier: 'Lower', startDeg: 292, endDeg: 315, basePrice: 64, rows: 10, seatsPerRow: 18 },
  { code: '108', name: 'South-East Corner · Lower Tier', stand: 'South-East Corner', tier: 'Lower', startDeg: 315, endDeg: 338, basePrice: 56, rows: 10, seatsPerRow: 16 },
  { code: '109', name: 'Kestrel East · Lower Tier', stand: 'Kestrel Stand', tier: 'Lower', startDeg: 338, endDeg: 360, basePrice: 60, rows: 10, seatsPerRow: 18 },
  { code: '110', name: 'Kestrel Corner · Lower Tier', stand: 'Kestrel Stand', tier: 'Lower', startDeg: 0, endDeg: 22, basePrice: 58, rows: 10, seatsPerRow: 18 },
  { code: '111', name: 'Kestrel Wing · Lower Tier', stand: 'Kestrel Stand', tier: 'Lower', startDeg: 22, endDeg: 45, basePrice: 62, rows: 10, seatsPerRow: 18 },
  { code: '112', name: 'Kestrel Inner · Lower Tier', stand: 'Kestrel Stand', tier: 'Lower', startDeg: 45, endDeg: 68, basePrice: 64, rows: 10, seatsPerRow: 18 },
  { code: '113', name: 'Kestrel Stand · Lower Tier', stand: 'Kestrel Stand', tier: 'Lower', startDeg: 68, endDeg: 92, basePrice: 62, rows: 11, seatsPerRow: 20 },
  { code: '114', name: 'West Midfield · Lower Tier', stand: 'West Stand', tier: 'Lower', startDeg: 92, endDeg: 115, basePrice: 76, rows: 10, seatsPerRow: 18 },
  { code: '115', name: 'West Wing North · Lower Tier', stand: 'West Stand', tier: 'Lower', startDeg: 115, endDeg: 136, basePrice: 66, rows: 10, seatsPerRow: 18 },
  { code: '116', name: 'North-West Corner · Lower Tier', stand: 'North-West Corner', tier: 'Lower', startDeg: 136, endDeg: 158, basePrice: 54, rows: 10, seatsPerRow: 16 },

  // Club Seat Tier (4 premium midfield & executive wrap sections)
  { code: '201', name: 'Velmora Founders Club · West', stand: 'West Club', tier: 'Club', startDeg: 60, endDeg: 120, basePrice: 138, rows: 6, seatsPerRow: 20 },
  { code: '202', name: 'Horizon Lounge · North Club', stand: 'North Club', tier: 'Club', startDeg: 150, endDeg: 210, basePrice: 130, rows: 6, seatsPerRow: 20 },
  { code: '203', name: 'Meridian Executive · East Club', stand: 'East Club', tier: 'Club', startDeg: 240, endDeg: 300, basePrice: 145, rows: 6, seatsPerRow: 20 },
  { code: '204', name: 'Kestrel Skybox Club · South', stand: 'Kestrel Club', tier: 'Club', startDeg: 330, endDeg: 390, basePrice: 132, rows: 6, seatsPerRow: 20 },

  // Upper Tier (4 expansive panoramic upper deck stands)
  { code: '301', name: 'West Panoramic · Upper Tier', stand: 'West Upper', tier: 'Upper', startDeg: 45, endDeg: 135, basePrice: 36, rows: 8, seatsPerRow: 24 },
  { code: '302', name: 'North Terrace · Upper Tier', stand: 'North Upper', tier: 'Upper', startDeg: 135, endDeg: 225, basePrice: 32, rows: 8, seatsPerRow: 24 },
  { code: '303', name: 'East Panoramic · Upper Tier', stand: 'East Upper', tier: 'Upper', startDeg: 225, endDeg: 315, basePrice: 38, rows: 8, seatsPerRow: 24 },
  { code: '304', name: 'Kestrel Heights · Upper Tier', stand: 'Kestrel Upper', tier: 'Upper', startDeg: 315, endDeg: 405, basePrice: 34, rows: 8, seatsPerRow: 24 },
];

export const TIER_GEOMETRY = {
  Lower: {
    innerRadiusX: 59,
    innerRadiusZ: 42,
    rowStepX: 1.55,
    rowStepZ: 1.45,
    baseY: 2.4,
    rowRiseY: 0.72,
    colorHex: '#00d4ff',
  },
  Club: {
    innerRadiusX: 76,
    innerRadiusZ: 58,
    rowStepX: 1.45,
    rowStepZ: 1.35,
    baseY: 12.2,
    rowRiseY: 0.85,
    colorHex: '#f5b82e',
  },
  Upper: {
    innerRadiusX: 86,
    innerRadiusZ: 67,
    rowStepX: 1.65,
    rowStepZ: 1.55,
    baseY: 19.8,
    rowRiseY: 1.05,
    colorHex: '#38bdf8',
  },
};

export function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

export function rowIndexToLabel(idx) {
  // 0 -> A, 7 -> H, 25 -> Z, 26 -> AA
  if (idx < 26) return String.fromCharCode(65 + idx);
  const first = Math.floor(idx / 26) - 1;
  const second = idx % 26;
  return String.fromCharCode(65 + first) + String.fromCharCode(65 + second);
}

export function computeSectionMeta(spec) {
  const geo = TIER_GEOMETRY[spec.tier];
  const midDeg = (spec.startDeg + spec.endDeg) / 2;
  const midRad = degToRad(midDeg);
  const midRow = spec.rows / 2;

  const rx = geo.innerRadiusX + midRow * geo.rowStepX;
  const rz = geo.innerRadiusZ + midRow * geo.rowStepZ;
  const centerX = Number((Math.sin(midRad) * rx).toFixed(2));
  const centerZ = Number((Math.cos(midRad) * rz).toFixed(2));
  const centerY = Number((geo.baseY + midRow * geo.rowRiseY).toFixed(2));

  // Camera position floating cleanly in front/above the section looking toward the seats & pitch
  const camRx = Math.max(rx - 26, 22);
  const camRz = Math.max(rz - 22, 16);
  const cameraPos = [
    Number((Math.sin(midRad) * camRx).toFixed(2)),
    Number((centerY + 12.5).toFixed(2)),
    Number((Math.cos(midRad) * camRz).toFixed(2)),
  ];

  return {
    code: spec.code,
    name: spec.name,
    stand: spec.stand,
    tier: spec.tier,
    basePrice: spec.basePrice,
    startDeg: spec.startDeg,
    endDeg: spec.endDeg,
    totalRows: spec.rows,
    seatsPerRow: spec.seatsPerRow,
    geometry: {
      innerRadiusX: geo.innerRadiusX,
      innerRadiusZ: geo.innerRadiusZ,
      outerRadiusX: Number((geo.innerRadiusX + spec.rows * geo.rowStepX).toFixed(2)),
      outerRadiusZ: Number((geo.innerRadiusZ + spec.rows * geo.rowStepZ).toFixed(2)),
      baseY: geo.baseY,
      topY: Number((geo.baseY + spec.rows * geo.rowRiseY).toFixed(2)),
      center3D: [centerX, centerY, centerZ],
      sectionCameraPos: cameraPos,
      sectionLookAt: [centerX, centerY - 1.2, centerZ],
      colorHex: geo.colorHex,
    },
  };
}

export function computeSeatPosition(spec, rowIdx, seatIdx) {
  const geo = TIER_GEOMETRY[spec.tier];
  const padDeg = 1.2;
  const usableStart = spec.startDeg + padDeg;
  const usableEnd = spec.endDeg - padDeg;
  const t = spec.seatsPerRow > 1 ? seatIdx / (spec.seatsPerRow - 1) : 0.5;
  const angleRad = degToRad(usableStart + t * (usableEnd - usableStart));

  const rx = geo.innerRadiusX + rowIdx * geo.rowStepX;
  const rz = geo.innerRadiusZ + rowIdx * geo.rowStepZ;

  const x = Number((Math.sin(angleRad) * rx).toFixed(3));
  const z = Number((Math.cos(angleRad) * rz).toFixed(3));
  const y = Number((geo.baseY + rowIdx * geo.rowRiseY).toFixed(3));

  // Eye-level POV camera sits 1.25m above the seat base and slightly forward toward the pitch
  const povX = Number((Math.sin(angleRad) * (rx - 0.35)).toFixed(3));
  const povZ = Number((Math.cos(angleRad) * (rz - 0.35)).toFixed(3));
  const povY = Number((y + 1.25).toFixed(3));

  // Slight pitch-center bias so every seat looks cleanly toward the center circle
  const lookAtX = Number((-Math.sin(angleRad) * 6).toFixed(3));
  const lookAtY = 1.2;
  const lookAtZ = Number((-Math.cos(angleRad) * 4).toFixed(3));

  // Sightline score (72–99) favoring midfield angles and mid-elevation rows
  const midfieldProximity = Math.abs(Math.sin(angleRad)); // 1 at East/West midfield
  const idealRowFactor = 1 - Math.abs(rowIdx / Math.max(spec.rows - 1, 1) - 0.55);
  const tierBonus = spec.tier === 'Club' ? 6 : spec.tier === 'Lower' ? 3 : 0;
  const sightlineScore = Math.min(
    99,
    Math.max(70, Math.round(74 + midfieldProximity * 12 + idealRowFactor * 8 + tierBonus))
  );

  // Price variation: front rows and aisle seats carry small realistic premiums
  const rowPremium = Math.round((1 - rowIdx / Math.max(spec.rows, 1)) * (spec.tier === 'Club' ? 28 : 18));
  const aisle = seatIdx === 0 || seatIdx === spec.seatsPerRow - 1;
  const price = spec.basePrice + rowPremium + (aisle ? 4 : 0);

  return {
    row: rowIndexToLabel(rowIdx),
    rowIndex: rowIdx,
    seatNumber: seatIdx + 1,
    aisle,
    accessible: rowIdx === 0 && (seatIdx === 0 || seatIdx === spec.seatsPerRow - 1),
    price,
    sightlineScore,
    coords3D: { x, y, z },
    povCamera: { x: povX, y: povY, z: povZ },
    lookAt: { x: lookAtX, y: lookAtY, z: lookAtZ },
  };
}
