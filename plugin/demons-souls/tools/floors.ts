import type { Triangle, Vec3 } from './files.js';

/*
 * Where a block's floor is cut into floors (the Map's buttons): at heights, since the app picks the
 * player's floor by their height. A cut goes where it parts the most ground lying over other
 * ground, and away from the heights most of the ground is at, so a walk on uneven ground doesn't
 * flip the floor. Ground on two floors of one band is counted: that is what splits badly.
 */

/** A column's side, in the block's units (a metre): narrower than a corridor. */
const COLUMN = 1;
/** Two heights in a column nearer than this are one floor: its slope, a step, a doorstep. */
const HEADROOM = 2.5;
/** Cuts are tried every so many units, off the whole and half heights level ground is often at: ground at
 * a cut would be drawn on one floor and stood on in the other. */
const CUT_STEP = 0.5;
const CUT_OFFSET = 0.25;
/** A cut stops being worth a button under this share of the block's columns. */
const WORTH = 0.015;
export const MAX_FLOORS = 6;
/** Ground this near a cut counts against it. */
const NEAR = 1;

export interface Floors {
    /** the heights between floors, lowest first: one fewer than the floors */
    readonly cuts: readonly number[];
    /** the share of the block's columns where one floor still holds ground over ground */
    readonly unparted: number;
}

/** The lowest and the highest; Infinity and -Infinity of none. */
export const bounds = (values: readonly number[]): [number, number] =>
    values.reduce<[number, number]>(([low, high], v) => [Math.min(low, v), Math.max(high, v)], [Infinity, -Infinity]);

/** The height of a triangle's ground at a place seen from above, undefined off it (or where it stands on edge). */
export function groundAt({ at: [a, b, c] }: Triangle, x: number, z: number): number | undefined {
    const d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
    if (d === 0) return undefined;
    const wb = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d;
    const wc = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d;
    return wb < 0 || wc < 0 || wb + wc > 1 ? undefined : a[1] + wb * (b[1] - a[1]) + wc * (c[1] - a[1]);
}

/** The heights of the ground in each column a triangle's middle or centre covers, lowest first, those
 * within HEADROOM of the one below it dropped. */
export function columns(floor: readonly Triangle[]): number[][] {
    const found = new Map<string, number[]>();
    for (const t of floor) {
        const { at } = t;
        const [x0, x1] = bounds(at.map(p => Math.floor(p[0] / COLUMN)));
        const [z0, z1] = bounds(at.map(p => Math.floor(p[2] / COLUMN)));
        for (let i = x0; i <= x1; i++) {
            for (let j = z0; j <= z1; j++) {
                const y = groundAt(t, (i + 0.5) * COLUMN, (j + 0.5) * COLUMN);
                if (y === undefined) continue;
                const key = `${i},${j}`;
                const column = found.get(key);
                if (column) column.push(y);
                else found.set(key, [y]);
            }
        }
    }
    return [...found.values()].map(ys => {
        const kept: number[] = [];
        for (const y of ys.sort((p, q) => p - q)) {
            const below = kept[kept.length - 1];
            if (below === undefined || y - below >= HEADROOM) kept.push(y);
        }
        return kept;
    });
}

/* the columns' pairs of ground directly over ground */
const stacks = (cols: readonly number[][]): Array<[number, number, number]> =>
    cols.flatMap((ys, column) => ys.slice(1).map((y, i): [number, number, number] => [ys[i] ?? y, y, column]));

const parted = ([low, high]: readonly [number, number, number], cut: number): boolean => low < cut && high >= cut;

/** The block's floors: the cuts, taken one at a time by what each parts, until one is worth no button. */
export function cutFloors(floor: readonly Triangle[]): Floors {
    const cols = columns(floor);
    const heights = cols.flat();
    if (heights.length === 0) throw new Error('no ground seen from above');
    let left = stacks(cols);
    const cuts: number[] = [];
    const [low, high] = bounds(heights);
    while (cuts.length < MAX_FLOORS - 1) {
        /* the best cuts side by side: the one taken is the middle, as far from both floors as it goes */
        let best: { cuts: number[]; gain: number } = { cuts: [], gain: -Infinity };
        for (let cut = Math.ceil(low) + CUT_OFFSET; cut < high; cut += CUT_STEP) {
            const parts = left.filter(s => parted(s, cut)).length;
            if (parts < WORTH * cols.length || parts < best.gain) continue;
            const gain = parts - heights.filter(y => Math.abs(y - cut) < NEAR).length / 2;
            if (gain > best.gain) best = { cuts: [cut], gain };
            else if (gain === best.gain && cut - (best.cuts[best.cuts.length - 1] ?? cut) === CUT_STEP) best.cuts.push(cut);
        }
        const middle = best.cuts[best.cuts.length >> 1];
        if (middle === undefined) break;
        cuts.push(middle);
        left = left.filter(s => !parted(s, middle));
    }
    return { cuts: cuts.sort((p, q) => p - q), unparted: new Set(left.map(s => s[2])).size / cols.length };
}

/** A triangle's height: its corners' middle. */
export const heightOf = (at: readonly [Vec3, Vec3, Vec3]): number => (at[0][1] + at[1][1] + at[2][1]) / 3;

/** The triangles with each that crosses a height parted there, so a ramp goes from floor to floor in a line across. */
export function partAt(floor: readonly Triangle[], cut: number): readonly Triangle[] {
    return floor.flatMap(t => {
        const { at, piece } = t;
        if (at.every(p => p[1] >= cut) || at.every(p => p[1] <= cut)) return [t];
        const crossing = (a: Vec3, b: Vec3): Vec3 => {
            /* always from the lower end, so two triangles sharing the side part it at one point */
            const [p, q] = a[1] < b[1] ? [a, b] : [b, a];
            const share = (cut - p[1]) / (q[1] - p[1]);
            return [p[0] + share * (q[0] - p[0]), cut, p[2] + share * (q[2] - p[2])];
        };
        const side = (kept: (y: number) => boolean): Triangle[] => {
            const ring: Vec3[] = [];
            at.forEach((a, i) => {
                const b = at[(i + 1) % at.length] ?? a;
                if (kept(a[1])) ring.push(a);
                if ((a[1] < cut && b[1] > cut) || (a[1] > cut && b[1] < cut)) ring.push(crossing(a, b));
            });
            const [first] = ring;
            return ring.slice(2).flatMap((c, i) => {
                const b = ring[i + 1];
                return first && b ? [{ at: [first, b, c] as const, piece }] : [];
            });
        };
        return [...side(y => y <= cut), ...side(y => y >= cut)];
    });
}

/** The pieces above the longest drop: the one that falls furthest, and all that lies under its top, left out. */
export function aboveTheDrop(floor: readonly Triangle[]): Triangle[] {
    const spans = new Map<number, [number, number]>();
    for (const { at, piece } of floor) {
        const [low, high] = bounds(at.map(p => p[1]));
        const span = spans.get(piece);
        spans.set(piece, span ? [Math.min(span[0], low), Math.max(span[1], high)] : [low, high]);
    }
    const [drop] = [...spans.values()].sort((a, b) => b[1] - b[0] - (a[1] - a[0]));
    if (!drop) throw new Error('no ground');
    return floor.filter(t => (spans.get(t.piece)?.[0] ?? -Infinity) >= drop[1] - HEADROOM);
}
