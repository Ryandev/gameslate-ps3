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

/**
 * A texture's colours, or a part of it alone: whole blocks are skipped, so a corner of a large one is quick. The
 * loop keeps to plain numbers: the sandbox is slow at making objects.
 */
export function decode(t: Texture, left = 0, top = 0, width = t.width - left, height = t.height - top): Picture {
    const { data } = t;
    const pixels = new Uint8Array(width * height * 4);
    const blockBytes = t.alphaBlocks ? 16 : 8;
    const across = Math.ceil(t.width / BLOCK);
    for (let by = Math.floor(top / BLOCK); by * BLOCK < top + height; by++) {
        for (let bx = Math.floor(left / BLOCK); bx * BLOCK < left + width; bx++) {
            const at = (by * across + bx) * blockBytes;
            const c = at + blockBytes - 8;
            const c0 = (data[c] ?? 0) | ((data[c + 1] ?? 0) << 8);
            const c1 = (data[c + 2] ?? 0) | ((data[c + 3] ?? 0) << 8);
            const four = t.alphaBlocks || c0 > c1;
            for (let y = 0; y < BLOCK; y++) {
                const row = data[c + 4 + y] ?? 0;
                const oy = by * BLOCK + y - top;
                if (oy < 0 || oy >= height) continue;
                for (let x = 0; x < BLOCK; x++) {
                    const ox = bx * BLOCK + x - left;
                    if (ox < 0 || ox >= width) continue;
                    const code = (row >> (2 * x)) & 3;
                    /* how much of the second colour is in it */
                    const mix = code === 0 ? 0 : code === 1 ? 1 : four ? (code - 1) / 3 : 0.5;
                    const o = (oy * width + ox) * 4;
                    const clear = !four && code === 3;
                    if (!clear) {
                        pixels[o] = red(c0) * (1 - mix) + red(c1) * mix;
                        pixels[o + 1] = green(c0) * (1 - mix) + green(c1) * mix;
                        pixels[o + 2] = blue(c0) * (1 - mix) + blue(c1) * mix;
                    }
                    pixels[o + 3] = clear ? 0 : 255;
                    if (!t.alphaBlocks) continue;
                    const bit = 3 * (y * BLOCK + x);
                    const b = at + 2 + (bit >> 3);
                    const pair = (data[b] ?? 0) | ((bit >> 3) < 5 ? (data[b + 1] ?? 0) << 8 : 0);
                    pixels[o + 3] = alphaOf(data[at] ?? 0, data[at + 1] ?? 0, (pair >> (bit & 7)) & 7);
                }
            }
        }
    }
    return { width, height, pixels };
}
