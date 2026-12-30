import { guardNotNull } from '@mabelguide/sdk';
import { DES_SCREEN } from '../on-screen-text.js';
import { decode, readTextures, type Picture, type Texture } from './textures.js';

/*
 * The game's own display for Ref's On screen page (DES-65), put together from the player's disc and never committed: each piece from the
 * sheet of `menu.tpf` it is on, where the layout file beside it (`menu.drb`, the dialogs `F20-00`, `F20_boss_HP` and `soul_param`) puts it.
 * How full the bars are, and what is in the hands, is an example of ours. There is no game behind it, and no letters: they are in other files.
 */

/** The disc's archive of menu pictures. */
export const SCREEN_FILE = 'menu.tpf';

/** Left, top, right and bottom. */
export type Box = readonly [left: number, top: number, right: number, bottom: number];

export interface Piece {
    readonly sheet: string;
    /** its place on the sheet */
    readonly from: Box;
    /** its place on the screen */
    readonly to: Box;
    /** stood on its side */
    readonly turned?: true;
}

const BARS = 'menu08';
const FRAMES = 'menu00';
const GAUGE = [375, 835] as const;
const FULL = 732;
/* what is left of a bar, over the dark of one that is empty */
const bar = (top: number, bottom: number, sheetTop: number, length: number): Piece[] => [
    { sheet: BARS, from: [GAUGE[0], 462, GAUGE[1], 474], to: [131, top, 131 + length, bottom] },
    { sheet: BARS, from: [GAUGE[0], sheetTop, GAUGE[1], sheetTop + 12], to: [131, top, 131 + Math.round(length * 0.8), bottom] },
    { sheet: BARS, from: [296, 244, 321, 264], to: [131 + length - 20, top - 4, 131 + length + 5, bottom + 4] },
];
/* a slot's picture, 62 by 94, on a page of 64 by 96 cells */
const inSlot = (sheet: string, column: number, row: number, [left, top]: readonly [number, number]): Piece => ({
    sheet,
    from: [column * 64 + 1, row * 96 + 1, column * 64 + 63, row * 96 + 95],
    to: [left, top, left + 62, top + 94],
});
const slotLines = (left: number, top: number): Piece[] => [
    { sheet: FRAMES, from: [307, 263, 389, 269], to: [left - 6, top - 6, left + 68, top] },
    { sheet: FRAMES, from: [306, 275, 388, 281], to: [left - 6, top + 94, left + 68, top + 100] },
];

/** Where each slot is, by its corner. */
export const SLOTS = { magic: [160, 480], item: [160, 576], left: [82, 533], right: [238, 535] } as const;

/** Every piece, the lowest first. */
export const SCREEN_PIECES: readonly Piece[] = [
    ...bar(66, 77, 405, Math.round(FULL * 0.45)),
    ...bar(83, 94, 419, Math.round(FULL * 0.25)),
    ...bar(100, 111, 433, Math.round(FULL * 0.36)),
    { sheet: BARS, from: [123, 242, 292, 373], to: [65, 43, 233, 173] },
    { sheet: FRAMES, from: [264, 313, 303, 352], to: [82, 88, 121, 127] },
    { sheet: BARS, from: [300, 276, 374, 323], to: [1155, 65, 1202, 139], turned: true },
    { sheet: FRAMES, from: [264, 313, 303, 352], to: [1162, 87, 1192, 117] },
    inSlot('icon20', 4, 0, SLOTS.magic),
    inSlot('icon10', 4, 2, SLOTS.item),
    inSlot('icon00', 1, 4, SLOTS.left),
    inSlot('icon00', 8, 0, SLOTS.right),
    ...Object.values(SLOTS).flatMap(([left, top]) => slotLines(left, top)),
    { sheet: BARS, from: [79, 404, 98, 423], to: [83, 534, 102, 553] },
    { sheet: BARS, from: [102, 404, 121, 423], to: [239, 536, 258, 555] },
    { sheet: BARS, from: [79, 426, 98, 445], to: [161, 577, 180, 596] },
    { sheet: 'menu11', from: [217, 485, 243, 511], to: [1010, 644, 1041, 670] },
    { sheet: FRAMES, from: [307, 263, 389, 269], to: [1008, 639, 1192, 645] },
    { sheet: FRAMES, from: [306, 275, 388, 281], to: [1007, 670, 1192, 676] },
    { sheet: BARS, from: [GAUGE[0], 462, GAUGE[1], 474], to: [336, 626, 1003, 638] },
    { sheet: BARS, from: [GAUGE[0], 405, GAUGE[1], 417], to: [336, 626, 803, 638] },
    { sheet: BARS, from: [373, 477, 423, 500], to: [336, 617, 386, 640] },
    { sheet: BARS, from: [423, 477, 972, 500], to: [386, 617, 953, 640] },
    { sheet: BARS, from: [972, 477, 1022, 500], to: [953, 617, 1003, 640] },
];

/* a stone grey, dark enough for the bars and light enough for the frames */
const BEHIND = [44, 42, 40] as const;

function lay(onto: Picture, sheet: Texture, { from, to, turned }: Piece): void {
    const [left, top, right, bottom] = from;
    const part = decode(sheet, left, top, right - left, bottom - top);
    const [width, height] = [to[2] - to[0], to[3] - to[1]];
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const [across, down] = turned ? [y / height, 1 - (x + 1) / width] : [x / width, y / height];
            const i = (Math.floor(down * part.height) * part.width + Math.floor(across * part.width)) * 4;
            const o = ((to[1] + y) * onto.width + to[0] + x) * 4;
            const clear = (part.pixels[i + 3] ?? 0) / 255;
            for (let c = 0; c < 3; c++) onto.pixels[o + c] = Math.round((part.pixels[i + c] ?? 0) * clear + (onto.pixels[o + c] ?? 0) * (1 - clear));
        }
}

/** The display, from the disc's menu pictures. */
export function screenDrawn(archive: Uint8Array): Picture {
    const sheets = readTextures(archive);
    const { width, height } = DES_SCREEN;
    const pixels = new Uint8Array(width * height * 4);
    new Uint32Array(pixels.buffer).fill((BEHIND[0] | (BEHIND[1] << 8) | (BEHIND[2] << 16) | (255 << 24)) >>> 0);
    const out: Picture = { width, height, pixels };
    for (const piece of SCREEN_PIECES) {
        const sheet = sheets.get(piece.sheet);
        guardNotNull(sheet, () => `${SCREEN_FILE} holds no ${piece.sheet}`);
        lay(out, sheet, piece);
    }
    return out;
}
