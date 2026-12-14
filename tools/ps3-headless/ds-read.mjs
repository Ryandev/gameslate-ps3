// ds-read.mjs <snapdir> <expr>... : each expr is a guest address with derefs, e.g. "[[0x01b4f21c]+8]+0x78:u32x16"
// [x] reads a u32 at x. After ':' the dump: <u32|s32|f32|u8|u16|hex>x<count>
import fs from 'node:fs';
const [dir, ...exprs] = process.argv.slice(2);
const idx = JSON.parse(fs.readFileSync(`${dir}/index.json`, 'utf8')).index.map(([a, l]) => [parseInt(a, 16), l, a]);
function bytes(addr, n) {
  for (const [a, l, h] of idx) if (addr >= a && addr + n <= a + l) {
    const fd = fs.openSync(`${dir}/${h.padStart(8, '0')}.bin`, 'r'); const b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, addr - a); fs.closeSync(fd); return b;
  }
  throw new Error(`unmapped 0x${addr.toString(16)}`);
}
function evalAddr(s) {
  s = s.trim();
  let depth = 0;
  // split top-level + terms
  const terms = []; let cur = '';
  for (const c of s) { if (c === '[') depth++; if (c === ']') depth--; if ((c === '+' || c === '-') && depth === 0 && cur) { terms.push(cur); cur = c; } else cur += c; }
  terms.push(cur);
  let v = 0;
  for (let t of terms) { let sign = 1; if (t[0] === '+') t = t.slice(1); else if (t[0] === '-') { sign = -1; t = t.slice(1); }
    const val = t.startsWith('[') ? bytes(evalAddr(t.slice(1, -1)), 4).readUInt32BE(0) : Number(t); v += sign * val; }
  return v >>> 0;
}
for (const e of exprs) {
  const [a, fmt = 'u32x1'] = e.split(':');
  try {
    const addr = evalAddr(a); const cut = fmt.lastIndexOf('x'); const ty = fmt.slice(0, cut); const cnt = fmt.slice(cut + 1); const n = Number(cnt);
    const sz = { u8: 1, u16: 2, u32: 4, s32: 4, f32: 4, hex: 1 }[ty]; if (sz === undefined) throw new Error(`unknown type ${ty}`); const b = bytes(addr, sz * n);
    const vals = []; for (let k = 0; k < n; k++) vals.push(ty === 'u8' ? b[k] : ty === 'u16' ? b.readUInt16BE(k * 2) : ty === 'u32' ? '0x' + b.readUInt32BE(k * 4).toString(16) : ty === 's32' ? b.readInt32BE(k * 4) : ty === 'f32' ? b.readFloatBE(k * 4).toFixed(3) : b[k].toString(16).padStart(2, '0'));
    console.log(`${e} @0x${addr.toString(16)}: ${vals.join(' ')}`);
  } catch (err) { console.log(`${e}: ${err.message}`); }
}
