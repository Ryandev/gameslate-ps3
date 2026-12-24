import type { ScreenPicture } from '../ref-pictures.js';
import { decode, readTextures, type Picture, type Texture } from './textures.js';

/*
 * The people the game's loading screens introduce, cut from them. A screen is wider than its square texture: what
 * is past its right edge lies along the texture's foot, on its side.
 */

export const SCREEN_WIDTH = 1280;
export const SCREEN_HEIGHT = 719;
/* the texture's own side, which the screen's first columns fill */
const SHEET = 1024;
/* where the rest begins, its first column a row, each row read from the right */
const REST_TOP = 725;

/** A part of a screen, as the game shows it. */
export function screenPart(sheet: Texture, left: number, top: number, width: number, height: number): Picture {
    if (sheet.width !== SHEET || sheet.height !== SHEET) throw new Error('loading screen: not a texture of its size');
    if (left < 0 || top < 0 || left + width > SCREEN_WIDTH || top + height > SCREEN_HEIGHT) throw new Error('loading screen: a part outside it');
    const pixels = new Uint8Array(width * height * 4);
    const inSheet = Math.max(0, Math.min(width, SHEET - left));
    if (inSheet > 0) {
        const main = decode(sheet, left, top, inSheet, height).pixels;
        for (let y = 0; y < height; y++) pixels.set(main.subarray(y * inSheet * 4, (y + 1) * inSheet * 4), y * width * 4);
    }
    if (inSheet < width) {
        const across = width - inSheet;
        const from = left + inSheet - SHEET;
        const [restLeft, restWidth] = [SCREEN_HEIGHT - top - height, height];
        const rest = decode(sheet, restLeft, REST_TOP + from, restWidth, across).pixels;
        for (let y = 0; y < height; y++)
            for (let x = 0; x < across; x++) {
                const i = (x * restWidth + restWidth - 1 - y) * 4;
                pixels.set(rest.subarray(i, i + 4), (y * width + inSheet + x) * 4);
            }
    }
    return { width, height, pixels };
}

/** A solid picture made smaller, each pixel the mean of those it covers. */
export function shrunk({ width, height, pixels }: Picture, toWidth: number, toHeight: number): Picture {
    const out = new Uint8Array(toWidth * toHeight * 4);
    for (let y = 0; y < toHeight; y++) {
        const y0 = Math.floor((y * height) / toHeight);
        const y1 = Math.max(y0 + 1, Math.ceil(((y + 1) * height) / toHeight));
        for (let x = 0; x < toWidth; x++) {
            const x0 = Math.floor((x * width) / toWidth);
            const x1 = Math.max(x0 + 1, Math.ceil(((x + 1) * width) / toWidth));
            let r = 0;
            let g = 0;
            let b = 0;
            for (let sy = y0; sy < y1; sy++)
                for (let sx = x0; sx < x1; sx++) {
                    const i = (sy * width + sx) * 4;
                    r += pixels[i] ?? 0;
                    g += pixels[i + 1] ?? 0;
                    b += pixels[i + 2] ?? 0;
                }
            const count = (y1 - y0) * (x1 - x0);
            const o = (y * toWidth + x) * 4;
            out[o] = Math.round(r / count);
            out[o + 1] = Math.round(g / count);
            out[o + 2] = Math.round(b / count);
            out[o + 3] = 255;
        }
    }
    return { width: toWidth, height: toHeight, pixels: out };
}

/** A person cut from their screen's archive, at the size asked. */
export function screenPicture({ screen, at: [left, top, width] }: ScreenPicture, archive: Uint8Array, toWidth: number, toHeight: number): Picture {
    const sheet = readTextures(archive).get(screen);
    if (!sheet) throw new Error(`loading screen: ${screen}.tpf holds no ${screen}`);
    return shrunk(screenPart(sheet, left, top, width, Math.round((width * toHeight) / toWidth)), toWidth, toHeight);
}
