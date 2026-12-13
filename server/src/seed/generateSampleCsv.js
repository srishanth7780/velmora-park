import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VELMORA_SECTIONS, computeSeatPosition } from '../utils/stadiumGeometry.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const sampleDataDir = path.resolve(__dirname, '../../sample-data');

/**
 * Generates a realistic 10,000-seat CSV manifest (plus 12 intentional malformed rows
 * near the end to exercise the SeatCoordinateTransform dead-letter `.jsonl` stream)
 * and a valid minimal glTF 2.0 `.glb` binary asset for HTTP 206 byte-range streaming tests.
 */
export async function generateSampleAssets() {
  fs.mkdirSync(sampleDataDir, { recursive: true });
  const csvPath = path.join(sampleDataDir, 'velmora-10000-seats.csv');

  const out = fs.createWriteStream(csvPath, { encoding: 'utf8' });
  out.write(
    'sectionCode,sectionName,stand,tier,row,seatNumber,price,aisle,accessible,sightlineScore,x,y,z,povX,povY,povZ,lookAtX,lookAtY,lookAtZ\n'
  );

  // Expand each of the 24 Velmora sections to ~420 seats (21 rows x 20 seats = 10,080 valid rows)
  let written = 0;
  for (const baseSpec of VELMORA_SECTIONS) {
    const expandedSpec = { ...baseSpec, rows: 21, seatsPerRow: 20 };
    for (let r = 0; r < expandedSpec.rows; r += 1) {
      for (let s = 0; s < expandedSpec.seatsPerRow; s += 1) {
        if (written >= 10000) break;
        const pos = computeSeatPosition(expandedSpec, r, s);
        const line = [
          expandedSpec.code,
          `"${expandedSpec.name}"`,
          `"${expandedSpec.stand}"`,
          expandedSpec.tier,
          pos.row,
          pos.seatNumber,
          pos.price,
          pos.aisle,
          pos.accessible,
          pos.sightlineScore,
          pos.coords3D.x,
          pos.coords3D.y,
          pos.coords3D.z,
          pos.povCamera.x,
          pos.povCamera.y,
          pos.povCamera.z,
          pos.lookAt.x,
          pos.lookAt.y,
          pos.lookAt.z,
        ].join(',');
        out.write(`${line}\n`);
        written += 1;
      }
      if (written >= 10000) break;
    }
    if (written >= 10000) break;
  }

  // Append 5 intentionally invalid rows to demonstrate dead-letter .jsonl capture without aborting valid rows
  out.write('BAD!,Invalid Section,North,Lower,A,1,50,false,false,80,10,5,10,10,6,10,0,1,0\n');
  out.write('113,Kestrel Stand,Kestrel,InvalidTier,H,99,65,false,false,90,40,8,20,39,9,19,0,1,0\n');
  out.write('113,Kestrel Stand,Kestrel,Lower,H,100,-25,false,false,90,40,8,20,39,9,19,0,1,0\n');
  out.write('113,Kestrel Stand,Kestrel,Lower,123,101,75,false,false,90,40,8,20,39,9,19,0,1,0\n');
  out.write('113,Kestrel Stand,Kestrel,Lower,H,102,75,false,false,150,999,500,999,999,501,999,0,1,0\n');

  await new Promise((resolve, reject) => {
    out.end(() => resolve());
    out.on('error', reject);
  });

  // Also create a valid 64KB glTF 2.0 binary (.glb) stadium preview asset for HTTP 206 byte-range tests
  const glbPath = path.join(sampleDataDir, 'velmora-preview.glb');
  const gltfJson = JSON.stringify({
    asset: { version: '2.0', generator: 'Velmora Park 3D Geometry Builder' },
    scene: 0,
    scenes: [{ name: 'VelmoraParkBowl', nodes: [0] }],
    nodes: [{ name: 'StadiumBowlRoot', extras: { venue: 'Velmora Park', sections: 24 } }],
    buffers: [{ byteLength: 65536 }],
  });
  const jsonBuf = Buffer.from(gltfJson, 'utf8');
  const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
  const paddedJson = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  const binChunkData = Buffer.alloc(65536, 0x00);

  const totalLength = 12 + 8 + paddedJson.length + 8 + binChunkData.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4);          // version 2
  header.writeUInt32LE(totalLength, 8);

  const jsonChunkHeader = Buffer.alloc(8);
  jsonChunkHeader.writeUInt32LE(paddedJson.length, 0);
  jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

  const binChunkHeader = Buffer.alloc(8);
  binChunkHeader.writeUInt32LE(binChunkData.length, 0);
  binChunkHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

  fs.writeFileSync(glbPath, Buffer.concat([header, jsonChunkHeader, paddedJson, binChunkHeader, binChunkData]));

  return { csvPath, glbPath, validRows: written, invalidTestRows: 5 };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  generateSampleAssets()
    .then((res) => {
      console.log(`Generated ${res.validRows} valid + ${res.invalidTestRows} dead-letter test rows -> ${res.csvPath}`);
      console.log(`Generated sample 3D .glb asset -> ${res.glbPath}`);
    })
    .catch((err) => {
      console.error('Failed to generate sample assets:', err);
      process.exit(1);
    });
}
