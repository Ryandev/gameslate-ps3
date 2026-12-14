// Exploration only (not shipped): an ancestor that may read RPCS3's memory under ptrace_scope=1.
// Spawns argv, then serves commands written to <fifo>, one per line:
//   snap <dir>                     every allocated guest page outside RSX memory, as <dir>/<guest hex>.bin
//   peek <out> <guest hex> <len>   raw bytes of one guest range
// The guest's writable view is found as the core finds it (ps3-memory.ts): the ELF header at a
// 4 GiB step + 0x10000 in a shared mapping, the higher of the two views.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import readline from 'node:readline';

const [fifo, ...cmd] = process.argv.slice(2);
const child = spawn(cmd[0], cmd.slice(1), { stdio: 'inherit' });
child.on('exit', code => process.exit(code ?? 1));
const G4 = 1n << 32n;
const ELF = Buffer.from('7f454c4602020166', 'hex');

function descendants(pid) {
    const out = [];
    for (const d of fs.readdirSync('/proc')) {
        if (!/^\d+$/.test(d)) continue;
        try {
            const stat = fs.readFileSync(`/proc/${d}/stat`, 'utf8');
            const ppid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);
            out.push([Number(d), ppid]);
        } catch {
            /* the process ended while it was listed */
        }
    }
    const kids = new Map();
    for (const [p, pp] of out) kids.set(pp, [...(kids.get(pp) ?? []), p]);
    const all = [];
    const walk = p => (kids.get(p) ?? []).forEach(c => (all.push(c), walk(c)));
    walk(pid);
    return all;
}
function regions(pid) {
    return fs.readFileSync(`/proc/${pid}/maps`, 'utf8').split('\n').filter(Boolean).map(l => {
        const [range, perms] = l.split(/\s+/);
        const [s, e] = range.split('-').map(h => BigInt('0x' + h));
        return { s, e, perms };
    });
}
function readAt(fd, addr, len) {
    const buf = Buffer.alloc(len);
    try {
        const n = fs.readSync(fd, buf, 0, len, addr);
        return buf.subarray(0, n);
    } catch { return null; }
}
function findGuest() {
    for (const pid of descendants(process.pid)) {
        let regs;
        try { regs = regions(pid); } catch { continue; }
        const fd = (() => { try { return fs.openSync(`/proc/${pid}/mem`, 'r'); } catch { return null; } })();
        if (fd === null) continue;
        const hits = [];
        for (const r of regs) {
            if (!r.perms.endsWith('s') || !r.perms.startsWith('r')) continue;
            for (let step = r.s / G4; step * G4 + 0x10000n + 8n <= r.e; step++) {
                const at = step * G4 + 0x10000n;
                if (at < r.s) continue;
                const b = readAt(fd, at, 8);
                if (b && b.equals(ELF)) hits.push(at);
            }
        }
        if (hits.length) {
            const set = new Set(hits);
            const mirrors = hits.filter(h => !set.has(h + G4));
            if (mirrors.length !== 1) throw new Error(`guest in ${mirrors.length} places`);
            return { pid, fd, base: mirrors[0] - 0x10000n, regs };
        }
        fs.closeSync(fd);
    }
    throw new Error('no guest found');
}
function snap(dir) {
    const { fd, base, regs } = findGuest();
    fs.mkdirSync(dir, { recursive: true });
    const index = [];
    for (const r of regs) {
        const s = r.s > base ? r.s : base, e = r.e < base + G4 ? r.e : base + G4;
        if (e <= s || !r.perms.startsWith('r')) continue;
        const gs = s - base, ge = e - base;
        if (gs >= 0xc0000000n && gs < 0xd0000000n) continue; /* RSX local memory */
        for (let at = gs; at < ge; at += 0x1000000n) {
            const len = Number((ge - at) < 0x1000000n ? ge - at : 0x1000000n);
            const b = readAt(fd, Number(base + at), len);
            if (!b || !b.length) continue;
            fs.writeFileSync(`${dir}/${at.toString(16).padStart(8, '0')}.bin`, b);
            index.push([at.toString(16), b.length]);
        }
    }
    fs.writeFileSync(`${dir}/index.json`, JSON.stringify({ at: new Date().toISOString(), index }));
    fs.closeSync(fd);
}
/* the guest's 4 GiB only: past it lies RPCS3's own memory, which can hold the Steam client's */
const PEEK_MAX = 0x1000000;
function peek(out, addr, len) {
    const at = BigInt('0x' + addr), n = Number(len);
    if (!(n > 0 && n <= PEEK_MAX) || at + BigInt(n) > 0x100000000n) throw new Error(`peek ${addr} ${len} leaves the guest`);
    const { fd, base } = findGuest();
    const b = readAt(fd, Number(base + at), n);
    if (!b) { fs.closeSync(fd); throw new Error(`peek ${addr} ${len}: unreadable`); }
    fs.writeFileSync(out, b);
    fs.closeSync(fd);
}
function run(line) {
    const [op, ...a] = line.trim().split(/\s+/);
    const out = op === 'snap' ? `${a[0]}/done` : a[0];
    try {
        if (op === 'snap') snap(a[0]);
        else if (op === 'peek') peek(a[0], a[1], a[2]);
        else throw new Error(`unknown op ${op}`);
        if (op === 'snap') fs.writeFileSync(out, 'ok\n');
    } catch (e) { fs.writeFileSync(`${out}.err`, String(e?.stack ?? e)); }
}
function listen() {
    const rl = readline.createInterface({ input: fs.createReadStream(fifo) });
    rl.on('line', run);
    rl.on('close', listen);
}
setTimeout(listen, 200);
