import type { Vec3 } from './files.js';
import type { Picture } from './textures.js';

/*
 * A still of a character's model: seen from a side, cut to the part that shows who it is, lit from over
 * the viewer's shoulder, on nothing. The loops keep to plain numbers: the asset sandbox is slow at
 * making objects, and a demon is thousands of triangles.
 */

/* the core draws an opened entry's picture at most 206 by 142 px (its QUEST-18): twice that, for a
 * tablet's screen */
export const STILL_WIDTH = 412;
export const STILL_HEIGHT = 284;
const PAD = 4;
/* each pixel is the mean of this many across and down */
const SAMPLES = 2;

/** What a still draws: triangles by three corners each, all in one space, y up. */
export interface Figure {
    readonly positions: Float32Array;
    readonly normals: Float32Array;
    readonly uvs: Float32Array;
    readonly triangles: Uint32Array;
    /** its colours; undefined for bare grey */
    readonly picture: Picture | undefined;
}

/** The part of what the view shows that the picture is cut to, each edge a share of the whole from the left or the top. */
export interface StillCut {
    readonly left?: number;
    readonly right?: number;
    readonly top?: number;
    readonly bottom?: number;
}

export interface StillView {
    /** degrees the model turns about the vertical, 0 facing the viewer */
    readonly turn: number;
    /** degrees it is seen from above */
    readonly above: number;
    readonly cut?: StillCut;
    /** how much brighter than its pictures it is drawn; 1 when not said */
    readonly light?: number;
}

const RADIANS = Math.PI / 180;

/** A figure's corners as the view sees them: right, up and towards the viewer. */
function seen(points: Float32Array, { turn, above }: StillView): Float32Array {
    const [c, s] = [Math.cos(turn * RADIANS), Math.sin(turn * RADIANS)];
    const [ca, sa] = [Math.cos(above * RADIANS), Math.sin(above * RADIANS)];
    const out = new Float32Array(points.length);
    for (let i = 0; i < points.length; i += 3) {
        const [x, y, z] = [points[i] ?? 0, points[i + 1] ?? 0, points[i + 2] ?? 0];
        /* the game's models face down z, and x is to the right of one who looks up it */
        const right = x * c - z * s;
        const near = -(x * s + z * c);
        out[i] = right;
        out[i + 1] = y * ca - near * sa;
        out[i + 2] = y * sa + near * ca;
    }
    return out;
}

interface Frame {
    readonly scale: number;
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
}

/* the picture's size, and how the view lies on it, from what the triangles span */
function frameOf(figures: ReadonlyArray<{ at: Float32Array; triangles: Uint32Array }>, cut: StillCut = {}): Frame {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const { at, triangles } of figures)
        for (const v of triangles) {
            const [x, y] = [at[v * 3] ?? 0, at[v * 3 + 1] ?? 0];
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
        }
    if (!(x1 > x0 && y1 > y0)) throw new Error('still: nothing to draw');
    const left = x0 + (x1 - x0) * (cut.left ?? 0);
    const right = x0 + (x1 - x0) * (cut.right ?? 1);
    const top = y1 - (y1 - y0) * (cut.top ?? 0);
    const bottom = y1 - (y1 - y0) * (cut.bottom ?? 1);
    const scale = Math.min((STILL_WIDTH - 2 * PAD) / (right - left), (STILL_HEIGHT - 2 * PAD) / (top - bottom));
    return {
        scale: scale * SAMPLES,
        left: left - PAD / scale,
        top: top + PAD / scale,
        width: Math.round((right - left) * scale) + 2 * PAD,
        height: Math.round((top - bottom) * scale) + 2 * PAD,
    };
}

interface Canvas {
    readonly width: number;
    readonly height: number;
    readonly depth: Float32Array;
    readonly rgba: Uint8Array;
}

/* a colour below this much solid isn't drawn: hair and torn cloth are cut out of their pictures */
const SOLID = 128;
const AMBIENT = 0.5;
const LAMP: Vec3 = [-0.4, 0.5, 0.77];
const GREY = 150;

/* one figure's triangles over the canvas, the nearest kept */
function draw(c: Canvas, f: Figure, at: Float32Array, normals: Float32Array, frame: Frame, light: number): void {
    const { triangles, uvs, picture } = f;
    const { scale, left, top } = frame;
    const [lx, ly, lz] = LAMP;
    const [pw, ph] = [picture?.width ?? 1, picture?.height ?? 1];
    const px = picture?.pixels;
    for (let t = 0; t < triangles.length; t += 3) {
        const i0 = triangles[t] ?? 0;
        const i1 = triangles[t + 1] ?? 0;
        const i2 = triangles[t + 2] ?? 0;
        const x0 = ((at[i0 * 3] ?? 0) - left) * scale;
        const y0 = (top - (at[i0 * 3 + 1] ?? 0)) * scale;
        const x1 = ((at[i1 * 3] ?? 0) - left) * scale;
        const y1 = (top - (at[i1 * 3 + 1] ?? 0)) * scale;
        const x2 = ((at[i2 * 3] ?? 0) - left) * scale;
        const y2 = (top - (at[i2 * 3 + 1] ?? 0)) * scale;
        const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
        if (area === 0) continue;
        const fromX = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5));
        const toX = Math.min(c.width - 1, Math.floor(Math.max(x0, x1, x2) - 0.5));
        const fromY = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5));
        const toY = Math.min(c.height - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
        if (fromX > toX || fromY > toY) continue;
        const z0 = at[i0 * 3 + 2] ?? 0;
        const z1 = at[i1 * 3 + 2] ?? 0;
        const z2 = at[i2 * 3 + 2] ?? 0;
        /* lit at the corners; a surface seen from behind is lit as its front */
        const s0 = Math.abs((normals[i0 * 3] ?? 0) * lx + (normals[i0 * 3 + 1] ?? 0) * ly + (normals[i0 * 3 + 2] ?? 0) * lz);
        const s1 = Math.abs((normals[i1 * 3] ?? 0) * lx + (normals[i1 * 3 + 1] ?? 0) * ly + (normals[i1 * 3 + 2] ?? 0) * lz);
        const s2 = Math.abs((normals[i2 * 3] ?? 0) * lx + (normals[i2 * 3 + 1] ?? 0) * ly + (normals[i2 * 3 + 2] ?? 0) * lz);
        const u0 = uvs[i0 * 2] ?? 0;
        const u1 = uvs[i1 * 2] ?? 0;
        const u2 = uvs[i2 * 2] ?? 0;
        const v0 = uvs[i0 * 2 + 1] ?? 0;
        const v1 = uvs[i1 * 2 + 1] ?? 0;
        const v2 = uvs[i2 * 2 + 1] ?? 0;
        for (let y = fromY; y <= toY; y++) {
            for (let x = fromX; x <= toX; x++) {
                const w1 = ((x + 0.5 - x0) * (y2 - y0) - (x2 - x0) * (y + 0.5 - y0)) / area;
                if (w1 < 0) continue;
                const w2 = ((x1 - x0) * (y + 0.5 - y0) - (x + 0.5 - x0) * (y1 - y0)) / area;
                const w0 = 1 - w1 - w2;
                if (w2 < 0 || w0 < 0) continue;
                const o = y * c.width + x;
                const z = z0 * w0 + z1 * w1 + z2 * w2;
                if (z <= (c.depth[o] ?? 0)) continue;
                let r = GREY;
                let g = GREY;
                let b = GREY;
                if (px) {
                    const u = u0 * w0 + u1 * w1 + u2 * w2;
                    const v = v0 * w0 + v1 * w1 + v2 * w2;
                    const p = (Math.min(ph - 1, Math.floor((v - Math.floor(v)) * ph)) * pw + Math.min(pw - 1, Math.floor((u - Math.floor(u)) * pw))) * 4;
                    if ((px[p + 3] ?? 0) < SOLID) continue;
                    r = px[p] ?? 0;
                    g = px[p + 1] ?? 0;
                    b = px[p + 2] ?? 0;
                }
                const shade = light * (AMBIENT + (1 - AMBIENT) * (s0 * w0 + s1 * w1 + s2 * w2));
                c.depth[o] = z;
                c.rgba[o * 4] = Math.min(255, r * shade);
                c.rgba[o * 4 + 1] = Math.min(255, g * shade);
                c.rgba[o * 4 + 2] = Math.min(255, b * shade);
                c.rgba[o * 4 + 3] = 255;
            }
        }
    }
}

/** Each pixel the mean of its samples, a clear one lending no colour. */
function smoothed({ width, height, rgba }: Canvas): Picture {
    const [w, h] = [width / SAMPLES, height / SAMPLES];
    const pixels = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            let r = 0;
            let g = 0;
            let b = 0;
            let drawn = 0;
            for (let k = 0; k < SAMPLES * SAMPLES; k++) {
                const i = ((y * SAMPLES + Math.floor(k / SAMPLES)) * width + x * SAMPLES + (k % SAMPLES)) * 4;
                if (!rgba[i + 3]) continue;
                drawn++;
                r += rgba[i] ?? 0;
                g += rgba[i + 1] ?? 0;
                b += rgba[i + 2] ?? 0;
            }
            if (!drawn) continue;
            const o = (y * w + x) * 4;
            pixels[o] = Math.round(r / drawn);
            pixels[o + 1] = Math.round(g / drawn);
            pixels[o + 2] = Math.round(b / drawn);
            pixels[o + 3] = Math.round((255 * drawn) / (SAMPLES * SAMPLES));
        }
    }
    return { width: w, height: h, pixels };
}

/** The still; throws when the view shows nothing. */
export function renderStill(figures: readonly Figure[], view: StillView): Picture {
    const turned = figures.map(f => ({ f, at: seen(f.positions, view), normals: seen(f.normals, view) }));
    const frame = frameOf(turned.map(({ f, at }) => ({ at, triangles: f.triangles })), view.cut);
    const [width, height] = [frame.width * SAMPLES, frame.height * SAMPLES];
    const canvas: Canvas = { width, height, depth: new Float32Array(width * height).fill(-Infinity), rgba: new Uint8Array(width * height * 4) };
    for (const { f, at, normals } of turned) draw(canvas, f, at, normals, frame, view.light ?? 1);
    if (!canvas.rgba.some(v => v !== 0)) throw new Error('still: the view shows nothing');
    return smoothed(canvas);
}
