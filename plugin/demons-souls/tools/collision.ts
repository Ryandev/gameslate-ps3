import type { InputFile } from '@gameslate/sdk';
import { bounds } from './floors.js';
import { bndHeads, placed, readBnd, readCollisionParts, type Vec3 } from './files.js';
import { HAVOK_HEADER_BYTES, isHavokMesh, readHavokMeshes, TRIANGLE_INDICES, type HavokMesh } from './havok.js';

/*
 * What is past the end of the walkable floor: a wall, or a drop. The walking mesh doesn't say (no triangle of the disc's has
 * its "edge" mark), so each stretch of its edge is looked past in the block's collision, what the game itself bumps the
 * player into: something steep at body height is a wall; ground that falls away FALL or more, with nothing in the way, is a
 * drop. Everything else stays unknown, on purpose: a wrong answer is worse than none (DES-36).
 */

export type EdgeKind = 'wall' | 'drop' | 'unknown';

/** A side of the ground, from end to end, and the way off it (x and z, a unit long). */
export type Side = readonly [Vec3, Vec3, readonly [number, number]];

/** A side of the ground, or a stretch of one, and what it ends at. */
export interface End {
    readonly kind: EdgeKind;
    readonly side: Side;
}

/** What a collision is solid to: soulstruct's table for this game (facts only). Up to 8 it is solid to all, 14 and 15 kill what falls
 * into them. What 10, 12 and 18 are isn't known there, and 17 switches things: where one of them stands at a drop, it isn't called one.
 * The rest (water, cameras, enemies alone, the ways out of a part) don't stop the player. */
const SOLID_TO_ALL = 8;
const LETHAL: readonly number[] = [14, 15];
const UNSURE: readonly number[] = [10, 12, 17, 18];

/** An edge is looked past every so many metres. */
const STRETCH = 0.5;
/** Level ground goes on this far at most past the walkable floor before it is unknown what the floor ends at. */
const REACH = 3;
/** The floor ends about half a metre short of a wall: one this near is what it ends at, whatever the ground does before it. */
const AT_WALL = 1;
/** How far down the ground is for a drop. A lower ledge is unknown. */
export const FALL = 5;
/** Ground this near the height it was at goes on; a step up of it is climbed. */
const STEP = 1;
const CLIMB = 0.6;
/** Heights over the ground, in metres: where a wall stops a body, and where nothing may be for a drop. */
const BODY = [0.6, 0.9, 1.2] as const;
const WAIST = [0.9] as const;
/** A rail too low to stop a body, on ground that goes on behind it: a face at these heights that the ground doesn't climb. */
const RAIL = [0.3, 0.45] as const;
const RISE = 0.2;
const CLEAR = [0.3, 0.6, 0.9, 1.2, 1.6] as const;
/** A drop goes on this far past where it starts, each of these on: a crack in the ground is none. */
const LANDINGS = [0, 0.25, 0.5, 1] as const;
/** A face flatter than this (its normal's upward share) is a slope, not a wall. */
const SLOPE = 0.7;
/** Rays start this far back over the floor, so one standing on its edge is met. */
const BACK = 0.2;
/** How far a passage's walls are looked for from its middle. */
const PASSAGE = 4;

/* a whole part's edge is looked past some hundred thousand times in the build's sandbox: the loops here make no arrays */
const SQUARE = 2;
/** No question goes higher over an edge than this: CLIMB at each stretch to REACH, and a body. */
const OVER = REACH / STRETCH * CLIMB + 2;
const cell = (v: number): number => Math.floor(v / SQUARE);

/** The squares, seen from above, that anything will be asked about. */
class Squares {
    private readonly wide: number;
    private readonly deep: number;
    private readonly tops: Float64Array;
    /** From the lowest x and z to the highest, all included. */
    constructor(
        private readonly i0: number,
        private readonly j0: number,
        i1: number,
        j1: number,
    ) {
        this.wide = i1 - i0 + 1;
        this.deep = j1 - j0 + 1;
        this.tops = new Float64Array(this.wide * this.deep).fill(-Infinity);
    }
    get count(): number {
        return this.tops.length;
    }
    /** The first and last square a triangle can touch here, of those from `low` to `high`: the numbers are a file's, so may be anywhere. */
    acrossX(low: number, high: number): [number, number] {
        return [Math.max(low, this.i0), Math.min(high, this.i0 + this.wide - 1)];
    }
    acrossZ(low: number, high: number): [number, number] {
        return [Math.max(low, this.j0), Math.min(high, this.j0 + this.deep - 1)];
    }
    /** A square's place among them, or -1 outside. */
    at(i: number, j: number): number {
        const [x, z] = [i - this.i0, j - this.j0];
        return x < 0 || z < 0 || x >= this.wide || z >= this.deep ? -1 : x * this.deep + z;
    }
    /** Something at height `y` here will be asked about. */
    want(x: number, y: number, z: number): void {
        const at = this.at(cell(x), cell(z));
        if (at >= 0 && y + OVER > (this.tops[at] ?? NaN)) this.tops[at] = y + OVER;
    }
    /** The highest anything will be asked about in a square: -Infinity where nothing is. */
    top(at: number): number {
        return this.tops[at] ?? -Infinity;
    }
}

/** Triangles by where they are; only those over the squares wanted, and no higher, are kept. */
class Grid {
    /** three numbers a triangle: its lowest and highest, and where its corners are */
    private readonly squares: Array<number[] | undefined>;
    /** nine numbers a triangle, then the upward share of its normal */
    private readonly corners: number[] = [];
    constructor(private readonly plan: Squares) {
        this.squares = new Array<number[] | undefined>(plan.count);
    }
    private over(x: number, z: number): number[] | undefined {
        return this.squares[this.plan.at(cell(x), cell(z))];
    }
    add({ corners, triangles }: HavokMesh): void {
        const cells = new Float64Array(corners.length);
        for (let i = 0; i < corners.length; i++) cells[i] = cell(corners[i] ?? NaN);
        for (let t = 0; t < triangles.length; t += TRIANGLE_INDICES) {
            const a = (triangles[t] ?? 0) * 3;
            const b = (triangles[t + 1] ?? 0) * 3;
            const c = (triangles[t + 2] ?? 0) * 3;
            const [i0, i1] = this.plan.acrossX(Math.min(cells[a] ?? 0, cells[b] ?? 0, cells[c] ?? 0), Math.max(cells[a] ?? 0, cells[b] ?? 0, cells[c] ?? 0));
            const [j0, j1] = this.plan.acrossZ(Math.min(cells[a + 2] ?? 0, cells[b + 2] ?? 0, cells[c + 2] ?? 0), Math.max(cells[a + 2] ?? 0, cells[b + 2] ?? 0, cells[c + 2] ?? 0));
            const [ay, by, cy] = [corners[a + 1] ?? NaN, corners[b + 1] ?? NaN, corners[c + 1] ?? NaN];
            const low = Math.min(ay, by, cy);
            const high = Math.max(ay, by, cy);
            const at = this.corners.length;
            let kept = false;
            for (let i = i0; i <= i1; i++)
                for (let j = j0; j <= j1; j++) {
                    const place = this.plan.at(i, j);
                    if (place < 0 || low > this.plan.top(place)) continue;
                    const square = this.squares[place];
                    if (square) square.push(low, high, at);
                    else this.squares[place] = [low, high, at];
                    kept = true;
                }
            if (!kept) continue;
            for (let k = 0; k < 3; k++) this.corners.push(corners[a + k] ?? NaN);
            for (let k = 0; k < 3; k++) this.corners.push(corners[b + k] ?? NaN);
            for (let k = 0; k < 3; k++) this.corners.push(corners[c + k] ?? NaN);
            const [ux, uy, uz] = [(corners[b] ?? NaN) - (corners[a] ?? NaN), by - ay, (corners[b + 2] ?? NaN) - (corners[a + 2] ?? NaN)];
            const [vx, vy, vz] = [(corners[c] ?? NaN) - (corners[a] ?? NaN), cy - ay, (corners[c + 2] ?? NaN) - (corners[a + 2] ?? NaN)];
            const up = uz * vx - ux * vz;
            this.corners.push(Math.abs(up) / Math.hypot(uy * vz - uz * vy, up, ux * vy - uy * vx));
        }
    }
    /** The highest ground at a place that is no higher than `top`; -Infinity where there is none. */
    below(x: number, z: number, top: number): number {
        const square = this.over(x, z);
        let best = -Infinity;
        if (!square) return best;
        const p = this.corners;
        for (let n = 0; n < square.length; n += 3) {
            if ((square[n] ?? NaN) > top || (square[n + 1] ?? NaN) <= best) continue;
            const at = square[n + 2] ?? 0;
            const x0 = p[at] ?? NaN;
            const y0 = p[at + 1] ?? NaN;
            const z0 = p[at + 2] ?? NaN;
            const bx = (p[at + 3] ?? NaN) - x0;
            const bz = (p[at + 5] ?? NaN) - z0;
            const cx = (p[at + 6] ?? NaN) - x0;
            const cz = (p[at + 8] ?? NaN) - z0;
            const d = bx * cz - cx * bz;
            if (d === 0) continue;
            const b = ((x - x0) * cz - cx * (z - z0)) / d;
            if (b < 0 || b > 1) continue;
            const c = (bx * (z - z0) - (x - x0) * bz) / d;
            if (c < 0 || b + c > 1) continue;
            const y = y0 + b * ((p[at + 4] ?? NaN) - y0) + c * ((p[at + 7] ?? NaN) - y0);
            if (y <= top && y > best) best = y;
        }
        return best;
    }
    /** How far the nearest of some level lines goes, at most `length`, before it meets a face steeper than `slope`: one from each of
     * the `heights` over `y`. Infinity if none meets any. */
    ahead(x: number, y: number, z: number, heights: readonly number[], [dx, dz]: readonly [number, number], length: number, slope: number): number {
        let best = Infinity;
        let last: number[] | undefined;
        const p = this.corners;
        const lowest = y + (heights[0] ?? 0);
        const highest = y + (heights[heights.length - 1] ?? 0);
        for (let step = 0; step <= 2; step++) {
            const square = this.over(x + (step / 2) * length * dx, z + (step / 2) * length * dz);
            if (!square || square === last) continue;
            last = square;
            for (let n = 0; n < square.length; n += 3) {
                if ((square[n] ?? NaN) > highest || (square[n + 1] ?? NaN) < lowest) continue;
                const at = square[n + 2] ?? 0;
                if (!((p[at + 9] ?? NaN) < slope)) continue;
                const along = this.meets(at, x, y, z, heights, dx, dz);
                if (along >= 0 && along <= length && along < best) best = along;
            }
        }
        return best;
    }
    /* how far along the lines from (x, z) towards (dx, dz) the nearest meets a triangle; -1 where none does */
    private meets(at: number, x: number, y: number, z: number, heights: readonly number[], dx: number, dz: number): number {
        const p = this.corners;
        const ay = p[at + 1] ?? NaN;
        const by = p[at + 4] ?? NaN;
        const cy = p[at + 7] ?? NaN;
        const ax = (p[at] ?? NaN) - x;
        const az = (p[at + 2] ?? NaN) - z;
        const bx = (p[at + 3] ?? NaN) - x;
        const bz = (p[at + 5] ?? NaN) - z;
        const cx = (p[at + 6] ?? NaN) - x;
        const cz = (p[at + 8] ?? NaN) - z;
        /* each corner beside the line: all on one side, and no line meets it */
        const as = ax * dz - az * dx;
        const bs = bx * dz - bz * dx;
        const cs = cx * dz - cz * dx;
        if ((as > 0 && bs > 0 && cs > 0) || (as < 0 && bs < 0 && cs < 0)) return -1;
        const [al, bl, cl] = [ax * dx + az * dz, bx * dx + bz * dz, cx * dx + cz * dz];
        let best = -1;
        for (const over of heights) {
            const h = y + over;
            /* the triangle's cut at this height goes between two of its sides: beside the line and along it, at each */
            let [s0, l0, s1, l1, found] = [0, 0, 0, 0, 0];
            const cut = (py: number, ps: number, pl: number, qy: number, qs: number, ql: number): void => {
                if (py > h === qy > h) return;
                const share = (h - py) / (qy - py);
                const [beside, along] = [ps + share * (qs - ps), pl + share * (ql - pl)];
                if (found++ === 0) [s0, l0] = [beside, along];
                else [s1, l1] = [beside, along];
            };
            cut(ay, as, al, by, bs, bl);
            cut(by, bs, bl, cy, cs, cl);
            cut(cy, cs, cl, ay, as, al);
            if (found < 2 || s0 > 0 === s1 > 0) continue;
            const along = l0 + (s0 / (s0 - s1)) * (l1 - l0);
            if (along >= 0 && (best < 0 || along < best)) best = along;
        }
        return best;
    }
}

export interface Collision {
    /** The sides, each in the stretches that end at one thing. */
    readonly sorted: (sides: readonly Side[]) => End[];
    /** The walls that close a passage at the places asked for, each from one side of it to the other. */
    readonly closed: readonly Side[];
}

/** Whether a file is an archive of collision meshes, from the first bytes of each: cheap enough to ask of a whole disc. */
export function isCollision(file: InputFile): boolean {
    const heads = bndHeads(file, HAVOK_HEADER_BYTES);
    return heads !== undefined && heads.length > 0 && heads.every(isHavokMesh);
}

const mid = ([a, b]: Side, share: number): Vec3 => [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1]), a[2] + share * (b[2] - a[2])];
const stretchesOf = ([a, b]: Side): number => Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / STRETCH));

interface Grids {
    readonly solid: Grid;
    readonly lethal: Grid;
    /** what may be solid or not */
    readonly unsure: Grid;
}

function kindOf({ solid, lethal, unsure }: Grids, [x, y, z]: Vec3, out: readonly [number, number]): EdgeKind {
    const [dx, dz] = out;
    const ground = (from: number, top: number, grid = solid): number => grid.below(x + from * dx, z + from * dz, top);
    const wallWithin = (from: number, over: number, length: number): boolean =>
        solid.ahead(x + (from - BACK) * dx, over, z + (from - BACK) * dz, BODY, out, length + BACK, SLOPE) < Infinity;
    if (wallWithin(0, y, AT_WALL)) return 'wall';
    /* the ground itself must be in the collision: a bridge that is an object isn't, nor are its rails */
    let stood = [-0.1, -STRETCH, -2 * STRETCH].some(from => Math.abs(y - ground(from, y + STEP)) <= STEP);
    let level = y;
    let railed = false;
    for (let from = STRETCH; from <= REACH; from += STRETCH) {
        const next = ground(from, level + CLIMB);
        if (level - next > STEP) {
            const falls = LANDINGS.every(on => level - ground(from + on, level + CLIMB) >= FALL);
            const isClear = (grid: Grid): boolean =>
                grid.ahead(x + (from - STRETCH - BACK) * dx, level, z + (from - STRETCH - BACK) * dz, CLEAR, out, BACK + 3 * STRETCH, 1) === Infinity;
            const mayLand = LANDINGS.some(on => level - ground(from + on, level + CLIMB, unsure) < FALL);
            if (railed || !stood || !falls || !isClear(solid) || !isClear(unsure) || mayLand) return 'unknown';
            /* nothing at all below may be the next part's ground, which this part's files lack, unless a fall there kills */
            const bottomless = LANDINGS.some(on => ground(from + on, level) === -Infinity);
            return bottomless && ground(from + STRETCH, level, lethal) === -Infinity ? 'unknown' : 'drop';
        }
        if (wallWithin(from, next, STRETCH)) return 'wall';
        railed ||= next - level < RISE && solid.ahead(x + (from - STRETCH - BACK) * dx, level, z + (from - STRETCH - BACK) * dz, RAIL, out, BACK + STRETCH, SLOPE) < Infinity;
        level = next;
        stood = true;
    }
    return 'unknown';
}

/** The narrowest way across a place from wall to wall. */
function acrossAt(solid: Grid, [x, y, z]: Vec3): Side | undefined {
    const level = Math.max(solid.below(x, z, y + STEP), y - STEP);
    const TURNS = 36;
    let best: { width: number; side: Side } | undefined;
    for (let i = 0; i < TURNS; i++) {
        const turn = (Math.PI * i) / TURNS;
        const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
        const [one, other] = [solid.ahead(x, level, z, WAIST, [dx, dz], PASSAGE, SLOPE), solid.ahead(x, level, z, WAIST, [-dx, -dz], PASSAGE, SLOPE)];
        const width = one + other;
        if (width === Infinity || (best && best.width <= width)) continue;
        best = { width, side: [[x + one * dx, level, z + one * dz], [x - other * dx, level, z - other * dz], [-dz, dx]] };
    }
    return best?.side;
}

/** A block's collision near the sides it will be asked about, and what shuts the passages at some `places`. The rest isn't kept. */
export function readCollision(msb: Uint8Array, hkxbnd: Uint8Array, sides: readonly Side[], places: readonly Vec3[] = []): Collision {
    const ends = [...sides.flatMap(([a, b]) => [a, b]), ...places];
    const [[x0, x1], [z0, z1]] = [bounds(ends.map(p => p[0])), bounds(ends.map(p => p[2]))];
    const ROOM = REACH + PASSAGE;
    const squares = new Squares(cell(x0 - ROOM), cell(z0 - ROOM), cell(x1 + ROOM), cell(z1 + ROOM));
    const grids: Grids = { solid: new Grid(squares), lethal: new Grid(squares), unsure: new Grid(squares) };
    const middles = (side: Side): Vec3[] => {
        const n = stretchesOf(side);
        return Array.from({ length: n }, (_, i) => mid(side, (i + 0.5) / n));
    };
    for (const side of sides) for (const [x, y, z] of middles(side)) for (let on = -2; on <= REACH + 2; on += STRETCH) squares.want(x + on * side[2][0], y, z + on * side[2][1]);
    for (const [x, y, z] of places) for (let i = -PASSAGE - 1; i <= PASSAGE + 1; i++) for (let j = -PASSAGE - 1; j <= PASSAGE + 1; j++) squares.want(x + i, y, z + j);
    /* the disc keeps the meshes the map calls `h…` under `l…` */
    const meshes = readBnd(hkxbnd);
    for (const part of readCollisionParts(msb)) {
        const grid = part.filter <= SOLID_TO_ALL ? grids.solid : LETHAL.includes(part.filter) ? grids.lethal : UNSURE.includes(part.filter) ? grids.unsure : undefined;
        if (!grid) continue;
        const mesh = meshes.get(part.model.replace(/^h/, 'l'));
        if (!mesh) throw new Error(`the block bumps into ${part.model}, which its archive hasn't`);
        const still = [...part.position, ...part.rotation].every(v => v === 0) && part.scale.every(v => v === 1);
        for (const m of readHavokMeshes(mesh)) {
            if (!still)
                for (let i = 0; i < m.corners.length; i += 3) m.corners.set(placed(part, [m.corners[i] ?? NaN, m.corners[i + 1] ?? NaN, m.corners[i + 2] ?? NaN]), i);
            grid.add(m);
        }
    }
    return {
        sorted: sides_ =>
            sides_.flatMap(side => {
                const n = stretchesOf(side);
                const kinds = middles(side).map(at => kindOf(grids, at, side[2]));
                const out: End[] = [];
                let from = 0;
                kinds.forEach((kind, i) => {
                    if (kinds[i + 1] === kind) return;
                    out.push({ kind, side: [mid(side, from / n), mid(side, (i + 1) / n), side[2]] });
                    from = i + 1;
                });
                return out;
            }),
        closed: places.map(at => acrossAt(grids.solid, at)).filter(side => side !== undefined),
    };
}
