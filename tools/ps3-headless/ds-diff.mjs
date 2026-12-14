// ds-diff.mjs <max hits> <lo> <hi> <groupA snaps comma> <groupB> ... : u32 words (and bytes) constant within each group,
// different between every pair of groups. Prints address and each group's value.
import fs from 'node:fs';
const [max, lo, hi, ...groups] = process.argv.slice(2);
const G = groups.map(g => g.split(','));
const all = G.flat();
const idx = s => new Map(JSON.parse(fs.readFileSync(`snaps/${s}/index.json`, 'utf8')).index.map(([a, l]) => [parseInt(a, 16), [l, a]]));
const I = Object.fromEntries(all.map(s => [s, idx(s)]));
let n = 0;
for (const [at, [len, h]] of I[all[0]]) {
  if (at < Number(lo) || at >= Number(hi)) continue;
  if (!all.every(s => I[s].get(at)?.[0] === len)) continue;
  const B = Object.fromEntries(all.map(s => [s, fs.readFileSync(`snaps/${s}/${h.padStart(8, '0')}.bin`)]));
  for (let i = 0; i + 4 <= len; i += 4) {
    const vals = G.map(g => g.map(s => B[s].readUInt32BE(i)));
    if (!vals.every(v => v.every(x => x === v[0]))) continue;
    const firsts = vals.map(v => v[0]);
    if (new Set(firsts).size !== firsts.length) continue;
    console.log('0x' + (at + i).toString(16).padStart(8, '0'), firsts.map(x => x.toString(16)).join(' | '));
    if (++n >= Number(max)) process.exit(0);
  }
}
console.error(`${n} found`);
