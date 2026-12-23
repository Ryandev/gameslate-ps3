// ds-expr.mjs: the guest-address expressions ds-read.mjs and ds-probe.mjs's trace take:
// "[[0x01b4f21c]+8]+0x78:u32x16", where [x] reads a u32 at x, and after ':' <u32|s32|f32|u8|u16|hex>x<count>.
// `bytes(addr, n)` reads the guest and throws when the range isn't mapped.
const SIZE = { u8: 1, u16: 2, u32: 4, s32: 4, f32: 4, hex: 1 };

function evalAddr(text, bytes) {
    const terms = [];
    let depth = 0;
    let cur = '';
    for (const c of text.trim()) {
        if (c === '[') depth++;
        if (c === ']') depth--;
        if (depth < 0) throw new Error(`a ] too many: ${text}`);
        if ((c === '+' || c === '-') && depth === 0 && cur) {
            terms.push(cur);
            cur = c;
        } else cur += c;
    }
    terms.push(cur);
    if (depth !== 0) throw new Error(`a [ left open: ${text}`);
    let v = 0;
    for (const term of terms) {
        const sign = term[0] === '-' ? -1 : 1;
        const t = term.replace(/^[+-]/, '');
        if (t === '' || t.startsWith('[') !== t.endsWith(']')) throw new Error(`not an address: ${text}`);
        const val = t.startsWith('[') ? bytes(evalAddr(t.slice(1, -1), bytes), 4).readUInt32BE(0) : Number(t);
        if (Number.isNaN(val)) throw new Error(`not an address: ${t}`);
        v += sign * val;
    }
    return v >>> 0;
}

/** The address an expression names and the values there. */
export function readExpr(expr, bytes) {
    const [at, fmt = 'u32x1'] = expr.split(':');
    const cut = fmt.lastIndexOf('x');
    const type = fmt.slice(0, cut);
    const count = Number(fmt.slice(cut + 1));
    const size = SIZE[type];
    if (size === undefined || !(count > 0)) throw new Error(`unknown format ${fmt}`);
    const addr = evalAddr(at, bytes);
    const b = bytes(addr, size * count);
    const one = k => {
        switch (type) {
            case 'u8': return b[k];
            case 'u16': return b.readUInt16BE(k * 2);
            case 'u32': return `0x${b.readUInt32BE(k * 4).toString(16)}`;
            case 's32': return b.readInt32BE(k * 4);
            case 'f32': return Number(b.readFloatBE(k * 4).toFixed(3));
            default: return b[k].toString(16).padStart(2, '0');
        }
    };
    return { addr, values: Array.from({ length: count }, (_, k) => one(k)) };
}
