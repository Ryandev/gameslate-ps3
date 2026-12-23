// ds-read.mjs <snapdir> <expr>... : what each guest-address expression (ds-expr.mjs) holds in a snapshot
import fs from 'node:fs';
import { readExpr } from './ds-expr.mjs';
const [dir, ...exprs] = process.argv.slice(2);
const idx = JSON.parse(fs.readFileSync(`${dir}/index.json`, 'utf8')).index.map(([a, l]) => [parseInt(a, 16), l, a]);
function bytes(addr, n) {
    for (const [a, l, h] of idx)
        if (addr >= a && addr + n <= a + l) {
            const fd = fs.openSync(`${dir}/${h.padStart(8, '0')}.bin`, 'r');
            const b = Buffer.alloc(n);
            fs.readSync(fd, b, 0, n, addr - a);
            fs.closeSync(fd);
            return b;
        }
    throw new Error(`unmapped 0x${addr.toString(16)}`);
}
for (const e of exprs) {
    try {
        const { addr, values } = readExpr(e, bytes);
        console.log(`${e} @0x${addr.toString(16)}: ${values.join(' ')}`);
    } catch (err) {
        /* one unmapped read says so and the rest still print */
        console.log(`${e}: ${err.message}`);
    }
}
