import type { AssetOutput, InputFile } from '@gameslate/sdk';
import type { Side } from './collision.js';
import type { MsbPart, Triangle } from './files.js';
import { STRIP_END, UV_UNIT } from './flver.js';
import { LevelTextures } from './level-textures.js';
import { levelId, VIEW_H, VIEW_W, type Frame, type Ground } from './maps.js';
import { readPiece, type PieceSurface, type Worn } from './pieces.js';
import { rows, type Box } from './raster.js';
import type { Picture } from './textures.js';

/*
 * A block's levels as the game draws them, seen from straight above (DES-50 to DES-53): the level's own pieces and
 * textures, from the player's disc. It lies in the outline's own frame, and no line is painted: the app has the outline's.
 * What stands over a player's head is cut away, by the ground at each pixel, so a roof goes and a bridge stays; past the
 * ground a metre is drawn, dark, which is the foot of a wall.
 *
 * It runs in the core's sandbox, an interpreter, so it does each thing once. A level shows its own ground over the
 * levels' below, and those look the same from every level but for how dark they are: so each piece of ground is painted once,
 * on the level it's of, and `stacked` lays the levels over each other. Only the ground's own box is worked in.
 */
/** Pixels a drawing unit: at the zoom the Map opens at, an iPad shows them about one to one. */
const SHARP = 2;
/** What stands higher over the ground than this isn't drawn, in metres. */
export const HEAD_ROOM = 2;
/** How far past the ground's edge is drawn, in metres. */
export const REACH = 1;
/* how far under the walkable floor a surface still counts as it: the floor floats a little over what is seen, more on stairs */
const SINK = 3;
/* a mark laid on the ground (blood, a puddle) is as high as the ground */
const LAID = 0.05;
const TILE = 16;

/** Where on the page the picture is worked on, and how a place in the world gets there. */
interface Page {
    readonly box: Box;
    /** page x is `sx * x + tx`, page y `ty - sx * z` */
    readonly sx: number;
    readonly tx: number;
    readonly ty: number;
    /** tiles across the box */
    readonly across: number;
}

/** What one level adds to those below it: its own ground, and the edge round it. */
export interface Layer {
    /** the ground's pixels, the first `walkable` of them, then those just past it */
    readonly cells: Int32Array;
    readonly walkable: number;
    /** the ground's height at each of them, NaN elsewhere */
    readonly near: Float32Array;
    /** the height painted, and its colours */
    readonly height: Float32Array;
    readonly pixels: Uint8Array;
    /** the highest and lowest of `near` in each tile */
    readonly highest: Float32Array;
    readonly lowest: Float32Array;
}

function pageOf(f: Frame, floor: readonly Triangle[]): Page {
    const [sx, tx, ty] = [f.scale * SHARP, f.tx * SHARP, f.ty * SHARP];
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const { at } of floor)
        for (const [x, , z] of at) {
            x0 = Math.min(x0, sx * x + tx);
            x1 = Math.max(x1, sx * x + tx);
            y0 = Math.min(y0, ty - sx * z);
            y1 = Math.max(y1, ty - sx * z);
        }
    const room = Math.ceil(REACH * sx) + 1;
    const [left, top] = [Math.max(0, Math.floor(x0) - room), Math.max(0, Math.floor(y0) - room)];
    const box = { x0: left, y0: top, w: Math.min(VIEW_W * SHARP, Math.ceil(x1) + room) - left, h: Math.min(VIEW_H * SHARP, Math.ceil(y1) + room) - top };
    return { box, sx, tx, ty, across: Math.ceil(box.w / TILE) };
}

/* the pixels up to `steps` past those in `cells`, each as high as the ground it was reached from; none where `taken` says there is ground */
function spread(cells: Int32Array, from: number, near: Float32Array, taken: Uint8Array, w: number, steps: number): number {
    let [start, end] = [0, from];
    for (let s = 0; s < steps; s++) {
        let n = end;
        for (let c = start; c < end; c++) {
            const i = cells[c] ?? 0;
            const y = near[i] ?? 0;
            const x = i % w;
            for (let side = 0; side < 4; side++) {
                const j = side === 0 ? (x > 0 ? i - 1 : -1) : side === 1 ? (x + 1 < w ? i + 1 : -1) : side === 2 ? i - w : i + w;
                const was = near[j] ?? 0;
                if (was === was || taken[j] !== 0) continue;
                near[j] = y;
                cells[n++] = j;
            }
        }
        [start, end] = [end, n];
    }
    return end;
}

/** Ground no one is to see: the pixels a wall stands on, and the wall's height. */
interface Walled {
    readonly foot: number;
    readonly pixels: ReadonlySet<number>;
}
/* how thick a wall is, in metres: the ground ends this far short of one on the two sides together */
const WALL = 1;
/* the wall stands on ground this near its own height */
const FOOT = 2;

function walledBy({ box, sx, tx, ty }: Page, walls: readonly Side[]): Walled[] {
    return walls.map(([[ax, foot, az], [bx, , bz]]) => {
        const pixels = new Set<number>();
        const by = WALL / 2 / Math.hypot(bx - ax, bz - az);
        const [dx, dz] = [(bz - az) * by, (ax - bx) * by];
        const [x0, x1, x2, x3] = [sx * (ax + dx) + tx, sx * (bx + dx) + tx, sx * (ax - dx) + tx, sx * (bx - dx) + tx];
        const [y0, y1, y2, y3] = [ty - sx * (az + dz), ty - sx * (bz + dz), ty - sx * (az - dz), ty - sx * (bz - dz)];
        const fill = (row: number, from: number, to: number): void => {
            for (let x = from; x <= to; x++) pixels.add(row + x);
        };
        rows(box, x0, y0, x1, y1, x2, y2, fill);
        rows(box, x1, y1, x2, y2, x3, y3, fill);
        return { foot, pixels };
    });
}

/** A level's own ground on the page. `taken` holds which pixels a level so far has ground at, and gains this one's. */
function layerOf({ box, sx, tx, ty, across }: Page, band: readonly Triangle[], taken: Uint8Array, walled: readonly Walled[]): Layer {
    const { w, h } = box;
    const near = new Float32Array(w * h).fill(NaN);
    const cells = new Int32Array(w * h);
    let n = 0;
    for (const { at: [a, b, c] } of band) {
        const [ay, by, cy] = [a[1], b[1] - a[1], c[1] - a[1]];
        rows(box, sx * a[0] + tx, ty - sx * a[2], sx * b[0] + tx, ty - sx * b[2], sx * c[0] + tx, ty - sx * c[2], (row, from, to, w1, w2, d1, d2) => {
            for (let i = row + from; i <= row + to; i++, w1 += d1, w2 += d2) {
                const y = ay + by * w1 + cy * w2;
                const was = near[i] ?? 0;
                if (y <= was || (walled.length > 0 && walled.some(({ foot, pixels }) => Math.abs(foot - y) < FOOT && pixels.has(i)))) continue;
                if (was !== was) {
                    cells[n++] = i;
                    taken[i] = 1;
                }
                near[i] = y;
            }
        });
    }
    const all = spread(cells, n, near, taken, w, Math.round(REACH * sx));
    const highest = new Float32Array(across * Math.ceil(h / TILE)).fill(-Infinity);
    const lowest = new Float32Array(highest.length).fill(Infinity);
    for (let c = 0; c < all; c++) {
        const i = cells[c] ?? 0;
        const y = near[i] ?? 0;
        const x = i % w;
        const t = (((i - x) / w) >> 4) * across + (x >> 4);
        if (y > (highest[t] ?? 0)) highest[t] = y;
        if (y < (lowest[t] ?? 0)) lowest[t] = y;
    }
    return { cells: cells.slice(0, all), walkable: n, near, height: new Float32Array(w * h).fill(-Infinity), pixels: new Uint8Array(w * h * 4), highest, lowest };
}

/** A surface's corners on the page: across, down, and how high each is. */
interface Corners {
    readonly x: Float32Array;
    readonly y: Float32Array;
    readonly high: Float32Array;
}

function cornersOf(view: DataView, s: PieceSurface, { sx, tx, ty }: Page): Corners {
    const { count, stride, places, bone } = s;
    const [x, y, high] = [new Float32Array(count), new Float32Array(count), new Float32Array(count)];
    let at = s.corners + s.position;
    for (let v = 0; v < count; v++, at += stride) {
        x[v] = sx * view.getFloat32(at) + tx;
        high[v] = view.getFloat32(at + 4);
        y[v] = ty - sx * view.getFloat32(at + 8);
    }
    if (places.length > 0) {
        at = s.corners;
        for (let v = 0; v < count; v++, at += stride) {
            const m = places[bone === undefined ? 0 : view.getUint8(at + bone)];
            if (!m) throw new Error('level piece: a corner of a bone its surface hasn’t');
            const [px, py, pz] = [view.getFloat32(at + s.position), view.getFloat32(at + s.position + 4), view.getFloat32(at + s.position + 8)];
            x[v] = sx * ((m[0] ?? 0) * px + (m[1] ?? 0) * py + (m[2] ?? 0) * pz + (m[3] ?? 0)) + tx;
            high[v] = (m[4] ?? 0) * px + (m[5] ?? 0) * py + (m[6] ?? 0) * pz + (m[7] ?? 0);
            y[v] = ty - sx * ((m[8] ?? 0) * px + (m[9] ?? 0) * py + (m[10] ?? 0) * pz + (m[11] ?? 0));
        }
    }
    return { x, y, high };
}

/** The triangles that face up and may be seen on some level: three corners, and the levels, a bit each. */
function seenOf(view: DataView, s: PieceSurface, { x, y, high }: Corners, { box, across }: Page, layers: readonly Layer[]): number[] {
    const seen: number[] = [];
    const down = Math.ceil(box.h / TILE);
    /* the last two corners of the strip, each with its place */
    let [run, a, b] = [0, 0, 0];
    let [ax, ay, ah, bx, by, bh] = [0, 0, 0, 0, 0, 0];
    for (let i = 0, at = s.strips; i < s.indices; i++, at += 2) {
        const c = view.getUint16(at);
        if (c === STRIP_END) {
            run = 0;
            continue;
        }
        const cx = x[c] ?? 0;
        const cy = y[c] ?? 0;
        const ch = high[c] ?? 0;
        run++;
        /* each other triangle of a strip turns the other way */
        const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (run >= 3 && (run % 2 === 0 ? area > 0 : area < 0)) {
            const left = ax < bx ? (ax < cx ? ax : cx) : bx < cx ? bx : cx;
            const right = ax > bx ? (ax > cx ? ax : cx) : bx > cx ? bx : cx;
            const top = ay < by ? (ay < cy ? ay : cy) : by < cy ? by : cy;
            const foot = ay > by ? (ay > cy ? ay : cy) : by > cy ? by : cy;
            const fromX = Math.max(0, Math.floor((left - box.x0) / TILE));
            const toX = Math.min(across - 1, Math.floor((right - box.x0) / TILE));
            const fromY = Math.max(0, Math.floor((top - box.y0) / TILE));
            const toY = Math.min(down - 1, Math.floor((foot - box.y0) / TILE));
            if (fromX <= toX && fromY <= toY) {
                const low = (ah < bh ? (ah < ch ? ah : ch) : bh < ch ? bh : ch) - HEAD_ROOM;
                const most = (ah > bh ? (ah > ch ? ah : ch) : bh > ch ? bh : ch) + SINK;
                let on = 0;
                for (let l = 0; l < layers.length; l++) if (mayShow(layers[l], low, most, fromX, toX, fromY, toY, across)) on |= 1 << l;
                if (on !== 0) {
                    if (run % 2 === 0) seen.push(b, a, c, on);
                    else seen.push(a, b, c, on);
                }
            }
        }
        /* one at a time: a list made for each of a million corners is most of the time this takes */
        a = b;
        ax = bx;
        ay = by;
        ah = bh;
        b = c;
        bx = cx;
        by = cy;
        bh = ch;
    }
    return seen;
}

function mayShow(layer: Layer | undefined, low: number, most: number, fromX: number, toX: number, fromY: number, toY: number, across: number): boolean {
    if (!layer) return false;
    const { highest, lowest } = layer;
    for (let ty = fromY; ty <= toY; ty++)
        for (let t = ty * across + fromX; t <= ty * across + toX; t++) if (low <= (highest[t] ?? 0) && most >= (lowest[t] ?? 0)) return true;
    return false;
}

/* how often a texture is halved so that one of its texels is about a pixel: the middle over the surface as it's seen, not
 * of its sums, as a few triangles with a picture squeezed into them would blur all the rest */
function halvings(view: DataView, s: PieceSurface, { uv }: Worn, { width, height }: { readonly width: number; readonly height: number }, { x, y }: Corners, seen: readonly number[]): number {
    let [sum, page] = [0, 0];
    const at = s.corners + uv;
    for (let t = 0; t < seen.length; t += 4) {
        const a = seen[t] ?? 0;
        const b = seen[t + 1] ?? 0;
        const c = seen[t + 2] ?? 0;
        const u = view.getInt16(at + a * s.stride);
        const v = view.getInt16(at + a * s.stride + 2);
        const texels = Math.abs((view.getInt16(at + b * s.stride) - u) * (view.getInt16(at + c * s.stride + 2) - v) - (view.getInt16(at + c * s.stride) - u) * (view.getInt16(at + b * s.stride + 2) - v));
        const ax = x[a] ?? 0;
        const ay = y[a] ?? 0;
        const pixels = Math.abs(((x[b] ?? 0) - ax) * ((y[c] ?? 0) - ay) - ((x[c] ?? 0) - ax) * ((y[b] ?? 0) - ay));
        if (texels === 0 || pixels === 0) continue;
        sum += pixels * Math.log2(texels / pixels);
        page += pixels;
    }
    if (page === 0) return 0;
    return Math.max(0, Math.round((sum / page + Math.log2((width * height) / (UV_UNIT * UV_UNIT))) / 2));
}

/* the light where the game has none, how much of its own is kept and added, how much of its colour stays: raised most where
 * there is least, as near black in a tunnel it would show no ground; full light leaves a texture as it is */
const DARKEST = 0.33;
const KEPT = 0.4;
const RAISED = 0.54;
const TINT = 0.6;
const LEAST_LIGHT = 0.02;
/* under this the light's own colour fades out: raised as much as its brightness is, the leftovers of its packing are green and purple */
const COLOURED = 60;
const LIGHT = Float32Array.from({ length: 256 }, (_, i) => {
    const bright = Math.max(LEAST_LIGHT, i / 255);
    return Math.min(1, bright * KEPT + DARKEST + RAISED * Math.sqrt(bright)) / bright / 255;
});
const NO_LIGHT = new Uint8Array(4);
/* a slope is darker than flat ground, by up to this */
const STEEP = 0.4;

function paintSurface(view: DataView, s: PieceSurface, textures: LevelTextures, page: Page, layers: readonly Layer[]): void {
    const size = textures.sizeOf(s.first.name);
    /* a texture of another world's: the disc's level is drawn without it too */
    if (!size) return;
    const corners = cornersOf(view, s, page);
    const seen = seenOf(view, s, corners, page, layers);
    if (seen.length === 0) return;
    const wornAs = (worn: Worn | undefined): Picture | undefined => {
        const its = worn && textures.sizeOf(worn.name);
        return worn && its && textures.picture(worn.name, halvings(view, s, worn, its, corners, seen));
    };
    const one = textures.picture(s.first.name, halvings(view, s, s.first, size, corners, seen));
    const [two, light] = [wornAs(s.second), wornAs(s.light)];
    const [lit, lightWidth, lightHeight] = light ? [light.pixels, light.width, light.height] : [NO_LIGHT, 1, 1];
    const { x, y, high } = corners;
    const { stride, normal, mix, seeThrough } = s;
    const [uv1, uv2, uv3] = [s.first.uv, s.second?.uv ?? 0, s.light?.uv ?? 0];
    const [least, laid] = seeThrough ? [8, LAID] : [128, 0];
    for (let t = 0; t < seen.length; t += 4) {
        const a = seen[t] ?? 0;
        const b = seen[t + 1] ?? 0;
        const c = seen[t + 2] ?? 0;
        const on = seen[t + 3] ?? 0;
        const ah = high[a] ?? 0;
        const bh = (high[b] ?? 0) - ah;
        const ch = (high[c] ?? 0) - ah;
        const ca = s.corners + a * stride;
        const cb = s.corners + b * stride;
        const cc = s.corners + c * stride;
        /* read once something of the triangle shows */
        let read = false;
        let [u, v, u1, v1, u2, v2] = [0, 0, 0, 0, 0, 0];
        let [p, q, p1, q1, p2, q2] = [0, 0, 0, 0, 0, 0];
        let [m, n, m1, n1, m2, n2] = [0, 0, 0, 0, 0, 0];
        let [up, up1, up2, share, share1, share2] = [0, 0, 0, 0, 0, 0];
        for (let l = 0; l < layers.length; l++) {
            const layer = layers[l];
            if (!layer || (on & (1 << l)) === 0) continue;
            const { near, height, pixels } = layer;
            rows(page.box, x[a] ?? 0, y[a] ?? 0, x[b] ?? 0, y[b] ?? 0, x[c] ?? 0, y[c] ?? 0, (row, fromX, toX, w1, w2, d1, d2) => {
                for (let i = row + fromX, end = row + toX; i <= end; i++, w1 += d1, w2 += d2) {
                    const at = ah + bh * w1 + ch * w2;
                    const floor = near[i] ?? 0;
                    if (!(at <= floor + HEAD_ROOM) || at < floor - SINK || at <= (height[i] ?? 0) - laid) continue;
                    if (!read) {
                        read = true;
                        u = view.getInt16(ca + uv1) / UV_UNIT;
                        v = view.getInt16(ca + uv1 + 2) / UV_UNIT;
                        u1 = view.getInt16(cb + uv1) / UV_UNIT - u;
                        v1 = view.getInt16(cb + uv1 + 2) / UV_UNIT - v;
                        u2 = view.getInt16(cc + uv1) / UV_UNIT - u;
                        v2 = view.getInt16(cc + uv1 + 2) / UV_UNIT - v;
                        up = upward(view.getUint8(ca + normal + 1));
                        up1 = upward(view.getUint8(cb + normal + 1)) - up;
                        up2 = upward(view.getUint8(cc + normal + 1)) - up;
                        if (two) {
                            p = view.getInt16(ca + uv2) / UV_UNIT;
                            q = view.getInt16(ca + uv2 + 2) / UV_UNIT;
                            p1 = view.getInt16(cb + uv2) / UV_UNIT - p;
                            q1 = view.getInt16(cb + uv2 + 2) / UV_UNIT - q;
                            p2 = view.getInt16(cc + uv2) / UV_UNIT - p;
                            q2 = view.getInt16(cc + uv2 + 2) / UV_UNIT - q;
                            if (mix !== undefined) {
                                share = view.getUint8(ca + mix + 3) / 255;
                                share1 = view.getUint8(cb + mix + 3) / 255 - share;
                                share2 = view.getUint8(cc + mix + 3) / 255 - share;
                            }
                        }
                        if (light) {
                            m = view.getInt16(ca + uv3) / UV_UNIT;
                            n = view.getInt16(ca + uv3 + 2) / UV_UNIT;
                            m1 = view.getInt16(cb + uv3) / UV_UNIT - m;
                            n1 = view.getInt16(cb + uv3 + 2) / UV_UNIT - n;
                            m2 = view.getInt16(cc + uv3) / UV_UNIT - m;
                            n2 = view.getInt16(cc + uv3 + 2) / UV_UNIT - n;
                        }
                    }
                    let tu = u + u1 * w1 + u2 * w2;
                    let tv = v + v1 * w1 + v2 * w2;
                    let e = (Math.floor((tv - Math.floor(tv)) * one.height) * one.width + Math.floor((tu - Math.floor(tu)) * one.width)) * 4;
                    const solid = one.pixels[e + 3] ?? 0;
                    if (solid < least) continue;
                    let red = one.pixels[e] ?? 0;
                    let green = one.pixels[e + 1] ?? 0;
                    let blue = one.pixels[e + 2] ?? 0;
                    if (two) {
                        const part = share + share1 * w1 + share2 * w2;
                        tu = p + p1 * w1 + p2 * w2;
                        tv = q + q1 * w1 + q2 * w2;
                        e = (Math.floor((tv - Math.floor(tv)) * two.height) * two.width + Math.floor((tu - Math.floor(tu)) * two.width)) * 4;
                        red += ((two.pixels[e] ?? 0) - red) * part;
                        green += ((two.pixels[e + 1] ?? 0) - green) * part;
                        blue += ((two.pixels[e + 2] ?? 0) - blue) * part;
                    }
                    const flat = up + up1 * w1 + up2 * w2;
                    if (light) {
                        /* one of its texels is metres wide: between four of them, or the ground is in squares */
                        tu = (m + m1 * w1 + m2 * w2) * lightWidth - 0.5;
                        tv = (n + n1 * w1 + n2 * w2) * lightHeight - 0.5;
                        const left = Math.floor(tu);
                        const top = Math.floor(tv);
                        tu -= left;
                        tv -= top;
                        /* its sides are powers of two, so it goes round by its lowest bits */
                        const upper = (top & (lightHeight - 1)) * lightWidth;
                        const lower = ((top + 1) & (lightHeight - 1)) * lightWidth;
                        const right = (left + 1) & (lightWidth - 1);
                        const e00 = (upper + (left & (lightWidth - 1))) * 4;
                        const e10 = (upper + right) * 4;
                        const e01 = (lower + (left & (lightWidth - 1))) * 4;
                        const e11 = (lower + right) * 4;
                        const p11 = tu * tv;
                        const p10 = tu - p11;
                        const p01 = tv - p11;
                        const p00 = 1 - tu - p01;
                        const lr = (lit[e00] ?? 0) * p00 + (lit[e10] ?? 0) * p10 + (lit[e01] ?? 0) * p01 + (lit[e11] ?? 0) * p11;
                        const lg = (lit[e00 + 1] ?? 0) * p00 + (lit[e10 + 1] ?? 0) * p10 + (lit[e01 + 1] ?? 0) * p01 + (lit[e11 + 1] ?? 0) * p11;
                        const lb = (lit[e00 + 2] ?? 0) * p00 + (lit[e10 + 2] ?? 0) * p10 + (lit[e01 + 2] ?? 0) * p01 + (lit[e11 + 2] ?? 0) * p11;
                        const bright = lr * 0.3 + lg * 0.5 + lb * 0.2;
                        const by = (LIGHT[Math.floor(bright)] ?? 0) * flat;
                        const tint = bright < COLOURED ? (TINT * bright) / COLOURED : TINT;
                        const plain = Math.max(LEAST_LIGHT * 255, bright) - tint * bright;
                        red *= (plain + tint * lr) * by;
                        green *= (plain + tint * lg) * by;
                        blue *= (plain + tint * lb) * by;
                    } else {
                        red *= flat;
                        green *= flat;
                        blue *= flat;
                    }
                    e = i * 4;
                    if (seeThrough && pixels[e + 3] !== 0) {
                        const part = solid / 255;
                        red = (pixels[e] ?? 0) * (1 - part) + red * part;
                        green = (pixels[e + 1] ?? 0) * (1 - part) + green * part;
                        blue = (pixels[e + 2] ?? 0) * (1 - part) + blue * part;
                    }
                    pixels[e] = red > 255 ? 255 : red;
                    pixels[e + 1] = green > 255 ? 255 : green;
                    pixels[e + 2] = blue > 255 ? 255 : blue;
                    pixels[e + 3] = 255;
                    if (at > (height[i] ?? 0)) height[i] = at;
                }
            });
        }
    }
}
const upward = (byte: number): number => 1 - STEEP + (byte > 127 ? ((byte - 127) / 127) * STEEP : 0);

/* how light a block's own ground is made on the whole, the most it's raised for that, and where a light pixel is held back,
 * so a red enemy still stands out on it. One number a block: a room's own would show at the joins */
const WANTED = 88;
const MOST = 2.2;
const KNEE = 125;
const OVER = 0.35;
function gainOf(layers: readonly Layer[]): number {
    let [sum, n] = [0, 0];
    for (const { cells, walkable, pixels } of layers)
        for (let c = 0; c < walkable; c++) {
            const e = (cells[c] ?? 0) * 4;
            if (pixels[e + 3] === 0) continue;
            sum += (pixels[e] ?? 0) * 0.3 + (pixels[e + 1] ?? 0) * 0.59 + (pixels[e + 2] ?? 0) * 0.11;
            n++;
        }
    return sum === 0 ? 1 : Math.max(1, Math.min(MOST, (WANTED * n) / sum));
}

/* the levels below, a level at a time, as the outline's shades of them stand to its own level's (maps.ts BELOW_SHADES) */
const BELOW = [1, 0.58, 0.5, 0.44, 0.4, 0.36] as const;
/* past the ground */
const SCENERY = 0.4;
/* ground the disc has no picture for: a dark tint, which reads as a drop, never a hole in the page */
const NOTHING = [38, 41, 54] as const;
/* the shadow at the foot of a fall: from this fall on, this long, this deep at the foot */
const FALL = 1.5;
const SHADOW = 1.6;
const SHADE = 0.5;

/** The levels laid over each other, each as the player on it sees it: itself over those below, darker the further down. */
function* stacked({ box, sx }: Page, layers: readonly Layer[]): Generator<Uint8Array> {
    const { x0, y0, w, h } = box;
    const gain = gainOf(layers);
    const [ground, colours] = [new Float32Array(w * h).fill(NaN), new Uint8Array(w * h * 3)];
    /* the level each pixel is of, from 1; past the ground, the same below 0 */
    const level = new Int8Array(w * h);
    let shown: Int32Array = new Int32Array(0);
    for (const [l, { cells, walkable, near, pixels }] of layers.entries()) {
        const added = new Int32Array(cells.length);
        let n = 0;
        for (let c = 0; c < cells.length; c++) {
            const i = cells[c] ?? 0;
            const [from, to] = [i * 4, i * 3];
            const painted = pixels[from + 3] !== 0;
            const on = c < walkable;
            if (!on && !painted) continue;
            if (level[i] === 0) added[n++] = i;
            level[i] = on ? l + 1 : -l - 1;
            if (on) ground[i] = near[i] ?? NaN;
            const light = Math.max(pixels[from] ?? 0, pixels[from + 1] ?? 0, pixels[from + 2] ?? 0) * gain;
            const by = light > KNEE ? (gain * (KNEE + (light - KNEE) * OVER)) / light : gain;
            for (let k = 0; k < 3; k++) colours[to + k] = painted ? (pixels[from + k] ?? 0) * by : (NOTHING[k] ?? 0);
        }
        const all = new Int32Array(shown.length + n);
        all.set(shown);
        all.set(added.subarray(0, n), shown.length);
        shown = all;
        const shadow = shadows(ground, shown, w, Math.max(1, Math.round(SHADOW * sx)));
        const page = new Uint8Array(VIEW_W * SHARP * VIEW_H * SHARP * 4);
        for (let c = 0; c < shown.length; c++) {
            const i = shown[c] ?? 0;
            const of = level[i] ?? 0;
            const by = (BELOW[l + 1 - Math.abs(of)] ?? BELOW[5]) * (1 - (shadow[i] ?? 0)) * (of > 0 ? 1 : SCENERY);
            const x = i % w;
            const to = (((i - x) / w + y0) * VIEW_W * SHARP + x + x0) * 4;
            const from = i * 3;
            page[to] = (colours[from] ?? 0) * by;
            page[to + 1] = (colours[from + 1] ?? 0) * by;
            page[to + 2] = (colours[from + 2] ?? 0) * by;
            page[to + 3] = 255;
        }
        yield page;
    }
}

/* how much darker each pixel is for lying at the foot of a fall */
function shadows(ground: Float32Array, shown: Int32Array, w: number, steps: number): Float32Array {
    const out = new Float32Array(ground.length);
    let edge: number[] = [];
    for (let c = 0; c < shown.length; c++) {
        const i = shown[c] ?? 0;
        const y = (ground[i] ?? 0) + FALL;
        if ((ground[i - 1] ?? 0) >= y || (ground[i + 1] ?? 0) >= y || (ground[i - w] ?? 0) >= y || (ground[i + w] ?? 0) >= y) {
            edge.push(i);
            out[i] = SHADE;
        }
    }
    for (let s = 1; s < steps && edge.length > 0; s++) {
        const next: number[] = [];
        for (const i of edge)
            for (let side = 0; side < 4; side++) {
                const j = side === 0 ? i - 1 : side === 1 ? i + 1 : side === 2 ? i - w : i + w;
                if (out[j] !== 0 || !(Math.abs((ground[j] ?? NaN) - (ground[i] ?? 0)) < FALL)) continue;
                out[j] = SHADE * (1 - s / steps);
                next.push(j);
            }
        edge = next;
    }
    return out;
}

/** What a block's pictures are made of. */
export interface LevelFiles {
    /** its pieces, by the model's name in small letters */
    readonly pieces: ReadonlyMap<string, InputFile>;
    /** its world's texture archives */
    readonly textures: readonly InputFile[];
    /** walls that are objects, whose models aren't here: each is drawn as any wall is, a gap in the ground (DES-37) */
    readonly walls: readonly Side[];
}

const PART_PIECE = 0;

/** A block's levels, painted: each is the picture of the outline with its id (maps.ts `blockMap`). */
export function paintLevels({ frame, floor, bands }: Ground, parts: readonly MsbPart[], { pieces, textures: archives, walls }: LevelFiles): Layer[] {
    const page = pageOf(frame, floor);
    const taken = new Uint8Array(page.box.w * page.box.h);
    const walled = walledBy(page, walls);
    const layers = bands.map(band => layerOf(page, band, taken, walled));
    const textures = new LevelTextures(archives);
    /* what is seen through goes over everything else, another piece's ground too */
    const over: Array<readonly [DataView, PieceSurface]> = [];
    for (const part of parts) {
        const file = part.type === PART_PIECE ? pieces.get(part.model) : undefined;
        if (!file) continue;
        const bytes = file.read(0, file.size);
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        for (const surface of readPiece(bytes, part)) {
            if (surface.seeThrough) over.push([view, surface]);
            else paintSurface(view, surface, textures, page, layers);
        }
    }
    for (const [view, surface] of over) paintSurface(view, surface, textures, page, layers);
    return layers;
}

export function levelPictures(block: string, ground: Ground, parts: readonly MsbPart[], files: LevelFiles): AssetOutput[] {
    const layers = paintLevels(ground, parts, files);
    return Array.from(stacked(pageOf(ground.frame, ground.floor), layers), (pixels, level): AssetOutput => ({
        kind: 'image',
        purpose: 'map',
        id: levelId(block, level),
        encoding: { format: 'webp', quality: 85 },
        width: VIEW_W * SHARP,
        height: VIEW_H * SHARP,
        pixels,
    }));
}
