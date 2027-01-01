import { inflateSync } from 'node:zlib';

/** Bildpunkte eines PNG mit 8 Bit je Kanal als [r, g, b, a], sonst null. */
function pixels(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) return null;
  let at = 8, head, palette, alpha;
  const data = [];
  while (at < buf.length) {
    const size = buf.readUInt32BE(at), type = buf.toString('latin1', at + 4, at + 8), body = buf.subarray(at + 8, at + 8 + size);
    if (type === 'IHDR') head = { w: body.readUInt32BE(0), h: body.readUInt32BE(4), depth: body[8], kind: body[9], interlace: body[12] };
    else if (type === 'PLTE') palette = body;
    else if (type === 'tRNS') alpha = body;
    else if (type === 'IDAT') data.push(body);
    at += size + 12;
  }
  const n = { 2: 3, 3: 1, 6: 4 }[head.kind];
  if (!n || head.depth !== 8 || head.interlace) return null;
  const raw = inflateSync(Buffer.concat(data)), row = head.w * n, out = [];
  let before = Buffer.alloc(row);
  for (let y = 0; y < head.h; y++) {
    const filter = raw[y * (row + 1)], line = Buffer.from(raw.subarray(y * (row + 1) + 1, (y + 1) * (row + 1)));
    for (let x = 0; x < row; x++) {
      const a = x < n ? 0 : line[x - n], b = before[x], c = x < n ? 0 : before[x - n];
      const p = a + b - c, [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      line[x] += [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
    }
    for (let x = 0; x < row; x += n) out.push(head.kind === 3 ? [...palette.subarray(line[x] * 3, line[x] * 3 + 3), alpha?.[line[x]] ?? 255] : [line[x], line[x + 1], line[x + 2], n === 4 ? line[x + 3] : 255]);
    before = line;
  }
  return out;
}

const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
/** Die zwei Hauptfarben eines Logos, kräftige vor Schwarz. Weiß steht als zweite Farbe. */
export function logoColors(png) {
  const groups = new Map();
  for (const [r, g, b, a] of pixels(png) ?? []) {
    if (a < 200 || Math.min(r, g, b) > 200) continue;
    const key = [r, g, b].map((v) => v >> 5).join();
    const x = groups.get(key) ?? groups.set(key, { n: 0, sum: [0, 0, 0] }).get(key);
    x.n++; x.sum[0] += r; x.sum[1] += g; x.sum[2] += b;
  }
  const list = [...groups.values()].map(({ n, sum }) => { const c = sum.map((v) => Math.round(v / n)); return { n: n * (Math.max(...c) - Math.min(...c) > 60 ? 3 : 1), c }; }).sort((a, b) => b.n - a.n);
  return list.length ? [hex(list[0].c), '#FFFFFF'] : null;
}
