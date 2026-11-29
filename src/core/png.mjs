// Minimal PNG decode/encode for 8-bit RGB and RGBA. Playwright screenshots are non-interlaced PNGs.
import zlib from 'node:zlib';

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a),
    pb = Math.abs(p - b),
    pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilter(filter, row, prev, bpp) {
  const out = new Uint8Array(row.length);
  for (let i = 0; i < row.length; i++) {
    const left = i >= bpp ? out[i - bpp] : 0;
    const up = prev[i] || 0;
    const ul = i >= bpp ? prev[i - bpp] || 0 : 0;
    const x = row[i];
    if (filter === 0) out[i] = x;
    else if (filter === 1) out[i] = (x + left) & 255;
    else if (filter === 2) out[i] = (x + up) & 255;
    else if (filter === 3) out[i] = (x + ((left + up) >> 1)) & 255;
    else if (filter === 4) out[i] = (x + paeth(left, up, ul)) & 255;
    else throw new Error(`unsupported PNG filter ${filter}`);
  }
  return out;
}

/** @returns {{width:number,height:number,data:Uint8Array}} RGBA, row-major */
export function decodePng(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (!buf.subarray(0, 8).equals(SIG)) throw new Error('not a PNG');
  let off = 8,
    width = 0,
    height = 0,
    bitDepth = 0,
    colorType = 0,
    interlace = 0;
  const idat = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || interlace !== 0 || ![2, 6].includes(colorType))
    throw new Error(`unsupported PNG (depth ${bitDepth} type ${colorType} interlace ${interlace})`);
  const bpp = colorType === 6 ? 4 : 3;
  const inflated = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const out = new Uint8Array(width * height * 4);
  let s = 0;
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = inflated[s++];
    const row = inflated.subarray(s, s + stride);
    s += stride;
    const cur = unfilter(filter, row, prev, bpp);
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const j = x * bpp;
      out[i] = cur[j];
      out[i + 1] = cur[j + 1];
      out[i + 2] = cur[j + 2];
      out[i + 3] = bpp === 4 ? cur[j + 3] : 255;
    }
    prev = cur;
  }
  return { width, height, data: out };
}

/** Encode an RGBA buffer as a filter-0 PNG. Used by tests. */
export function encodePng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const row = y * (1 + width * 4);
    raw[row] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, row + 1);
  }
  const idat = zlib.deflateSync(raw);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const chunk = (type, data) => {
    const t = Buffer.from(type);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(Buffer.concat([t, data])) >>> 0, 0);
    return Buffer.concat([len, t, data, crc]);
  };
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}
