// ds-find.mjs <width u8|u16|u32|s32|f32> <snapdir>=<value> ... : guest addresses holding each value in
// every snapshot (big-endian), aligned to the width. A value "*" skips that snap; "!<n>" means anything but n.
import fs from 'node:fs';
const [width, ...pairs] = process.argv.slice(2);
const size = { u8: 1, u16: 2, u32: 4, s32: 4, f32: 4 }[width];
if (size === undefined) throw new Error(`unknown width ${width}`);
const get = (b, i) => width === 'u8' ? b[i] : width === 'u16' ? b.readUInt16BE(i) : width === 'u32' ? b.readUInt32BE(i) : width === 's32' ? b.readInt32BE(i) : b.readFloatBE(i);
function chunks(dir) {
  return JSON.parse(fs.readFileSync(`${dir}/index.json`, 'utf8')).index.map(([at, len]) => ({ at: parseInt(at, 16), len, file: `${dir}/${at.padStart(8, '0')}.bin` }));
}
function valueAt(dir, addr) {
  for (const c of chunks(dir)) if (addr >= c.at && addr + size <= c.at + c.len) {
    const fd = fs.openSync(c.file, 'r'); const b = Buffer.alloc(size); fs.readSync(fd, b, 0, size, addr - c.at); fs.closeSync(fd); return get(b, 0);
  }
  return undefined;
}
const specs = pairs.map(p => { const i = p.lastIndexOf('='); return { dir: p.slice(0, i), want: p.slice(i + 1) }; });
const match = (v, want) => want === '*' ? true : want.startsWith('!') ? v !== Number(want.slice(1)) : width === 'f32' ? Math.abs(v - Number(want)) < 0.01 : v === Number(want);
const [first, ...rest] = specs;
let cands = [];
for (const c of chunks(first.dir)) {
  const b = fs.readFileSync(c.file);
  for (let i = 0; i + size <= b.length; i += size) if (match(get(b, i), first.want)) cands.push(c.at + i);
}
for (const s of rest) cands = cands.filter(a => { const v = valueAt(s.dir, a); return v !== undefined && match(v, s.want); });
console.log(`${cands.length} candidates`);
for (const a of cands.slice(0, 60)) console.log('0x' + a.toString(16).padStart(8, '0'), specs.map(s => valueAt(s.dir, a)).join(' '));
