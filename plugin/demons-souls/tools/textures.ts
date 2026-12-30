import { guard } from '@mabelguide/sdk';
import { Reader } from './files.js';

/*
 * The disc's pictures (TPF archives of DXT-compressed textures), read by a reader of our own. DXT1 and
 * DXT5 are the published S3TC formats; the archive's layout is facts from SoulsFormats' and soulstruct's descriptions
 * of it, checked against the player's disc; no code from either (data-licensing.md).
 */

/** A picture's colours, four bytes a pixel, its corner at the top left. */
export interface Picture {
    readonly width: number;
    readonly height: number;
    readonly pixels: Uint8Array;
}

/** A picture still compressed, as the archive holds it. */
export interface Texture {
    readonly name: string;
    readonly width: number;
    readonly height: number;
    readonly alphaBlocks: boolean;
    readonly data: Uint8Array;
}

const TPF = { count: 8, entries: 0x10, stride: 0x20, data: 0, size: 4, format: 8, width: 0xc, height: 0xe, name: 0x18 } as const;
const DXT1 = 0;
/* DXT1 whose blocks may hold clear pixels: read the same way */
const DXT1_CLEAR = 1;
const DXT5 = 5;
const BLOCK = 4;

/** An archive's textures by name, in small letters. One in a format no model's colours use is left out. */
export function readTextures(bytes: Uint8Array): Map<string, Texture> {
    const r = new Reader(bytes, 'texture archive');
    if (r.name(0) !== 'tpf') throw new Error('not a TPF archive');
    const out = new Map<string, Texture>();
    for (let i = 0; i < r.u32(TPF.count); i++) {
        const at = TPF.entries + i * TPF.stride;
        const format = r.u8(at + TPF.format);
        if (format !== DXT1 && format !== DXT1_CLEAR && format !== DXT5) continue;
        const name = r.name(r.u32(at + TPF.name));
        out.set(name, {
            name,
            width: r.u16(at + TPF.width),
            height: r.u16(at + TPF.height),
            alphaBlocks: format === DXT5,
            data: r.slice(r.u32(at + TPF.data), r.u32(at + TPF.size)),
        });
    }
    return out;
}

/* a 16-bit colour's three parts, widened to eight bits */
const red = (c: number): number => ((c >> 11) * 255) / 31;
const green = (c: number): number => (((c >> 5) & 63) * 255) / 63;
const blue = (c: number): number => ((c & 31) * 255) / 31;

/* how clear a DXT5 block's pixel is, from its two ends and its 3-bit code */
function alphaOf(a: number, b: number, code: number): number {
    if (code === 0) return a;
    if (code === 1) return b;
    if (a > b) return ((8 - code) * a + (code - 1) * b) / 7;
    if (code === 6) return 0;
    if (code === 7) return 255;
    return ((6 - code) * a + (code - 1) * b) / 5;
}

/* a pixel as four bytes together: the sandbox and every PC it runs on keep the lowest first */
const packed = (r: number, g: number, b: number): number => (Math.floor(r) | (Math.floor(g) << 8) | (Math.floor(b) << 16) | (255 << 24)) >>> 0;
const between = (c0: number, c1: number, mix: number): number =>
    packed(red(c0) * (1 - mix) + red(c1) * mix, green(c0) * (1 - mix) + green(c1) * mix, blue(c0) * (1 - mix) + blue(c1) * mix);

/** The widest texture of any archive on the disc. */
export const WIDEST = 4096;

/**
 * A texture's colours, or a part of it alone: whole blocks are skipped, so a corner of a large one is quick. A block's
 * four colours are worked out once and its pixels only look them up: the sandbox is an interpreter, and slow at sums.
 */
export function decode(t: Texture, left = 0, top = 0, width = t.width - left, height = t.height - top): Picture {
    const { data } = t;
    /* before anything is set aside for it: a damaged file can say 65,535 by 65,535 */
    guard(Math.max(t.width, t.height) <= WIDEST, () => `texture ${t.name}: ${t.width} by ${t.height}, more than any on the disc`);
    const pixels = new Uint8Array(width * height * 4);
    const whole = new Uint32Array(pixels.buffer);
    const [colours, clears] = [new Uint32Array(4), new Uint8Array(8)];
    const blockBytes = t.alphaBlocks ? 16 : 8;
    const across = Math.ceil(t.width / BLOCK);
    for (let by = Math.floor(top / BLOCK); by * BLOCK < top + height; by++) {
        for (let bx = Math.floor(left / BLOCK); bx * BLOCK < left + width; bx++) {
            const at = (by * across + bx) * blockBytes;
            const c = at + blockBytes - 8;
            const c0 = (data[c] ?? 0) | ((data[c + 1] ?? 0) << 8);
            const c1 = (data[c + 2] ?? 0) | ((data[c + 3] ?? 0) << 8);
            const four = t.alphaBlocks || c0 > c1;
            colours[0] = between(c0, c1, 0);
            colours[1] = between(c0, c1, 1);
            colours[2] = between(c0, c1, four ? 1 / 3 : 0.5);
            colours[3] = four ? between(c0, c1, 2 / 3) : 0;
            if (t.alphaBlocks) for (let code = 0; code < 8; code++) clears[code] = alphaOf(data[at] ?? 0, data[at + 1] ?? 0, code);
            const fromX = Math.max(0, left - bx * BLOCK);
            const toX = Math.min(BLOCK, left + width - bx * BLOCK);
            const toY = Math.min(BLOCK, top + height - by * BLOCK);
            for (let y = Math.max(0, top - by * BLOCK); y < toY; y++) {
                const row = data[c + 4 + y] ?? 0;
                const o = (by * BLOCK + y - top) * width + bx * BLOCK - left;
                for (let x = fromX; x < toX; x++) whole[o + x] = colours[(row >> (2 * x)) & 3] ?? 0;
                if (!t.alphaBlocks) continue;
                for (let x = fromX; x < toX; x++) {
                    const bit = 3 * (y * BLOCK + x);
                    const b = at + 2 + (bit >> 3);
                    const pair = (data[b] ?? 0) | ((bit >> 3) < 5 ? (data[b + 1] ?? 0) << 8 : 0);
                    pixels[(o + x) * 4 + 3] = clears[(pair >> (bit & 7)) & 7] ?? 0;
                }
            }
        }
    }
    return { width, height, pixels };
}
