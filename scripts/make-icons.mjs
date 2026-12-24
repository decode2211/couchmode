// Generates the extension icons (no dependencies). Run: npm run icons
// Design: dark rounded square with a play triangle tilted on its side, as if
// the picture were being turned toward a head resting on a pillow.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const BG = [0x12, 0x14, 0x1a];
const ACCENT = [0x6e, 0xe7, 0xc8];
const SIZES = [16, 32, 48, 128];
const SS = 4; // supersampling per axis

function crc32(buf) {
  let c;
  const table = (crc32.table ??= Array.from({ length: 256 }, (_, n) => {
    c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  }));
  let crc = 0xffffffff;
  for (const b of buf) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Coordinates in a unit square [0,1]^2.
function inRoundedSquare(x, y) {
  const r = 0.22;
  const cx = Math.min(Math.max(x, r), 1 - r);
  const cy = Math.min(Math.max(y, r), 1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

function inTriangle(x, y) {
  // Play triangle pointing right, rotated 90 degrees + a 14 degree tilt about the centre.
  const a = ((90 + 14) * Math.PI) / 180;
  const dx = x - 0.5;
  const dy = y - 0.5;
  // rotate the sample point by -a to test against the upright triangle
  const ux = dx * Math.cos(-a) - dy * Math.sin(-a);
  const uy = dx * Math.sin(-a) + dy * Math.cos(-a);
  const pts = [
    [-0.17, -0.25],
    [-0.17, 0.25],
    [0.27, 0],
  ];
  const sign = (p1, p2, p3) =>
    (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
  const p = [ux, uy];
  const d1 = sign(p, pts[0], pts[1]);
  const d2 = sign(p, pts[1], pts[2]);
  const d3 = sign(p, pts[2], pts[0]);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

function render(size) {
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let cover = 0;
      let accent = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (x + (sx + 0.5) / SS) / size;
          const v = (y + (sy + 0.5) / SS) / size;
          if (inRoundedSquare(u, v)) {
            cover++;
            if (inTriangle(u, v)) accent++;
          }
        }
      }
      const total = SS * SS;
      const i = (y * size + x) * 4;
      const t = cover ? accent / cover : 0;
      for (let k = 0; k < 3; k++) px[i + k] = Math.round(BG[k] * (1 - t) + ACCENT[k] * t);
      px[i + 3] = Math.round((cover / total) * 255);
    }
  }
  return px;
}

mkdirSync('public/icons', { recursive: true });
for (const size of SIZES) {
  writeFileSync(`public/icons/icon-${size}.png`, encodePng(size, render(size)));
  console.log(`public/icons/icon-${size}.png`);
}
