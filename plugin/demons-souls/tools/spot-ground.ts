import type { InputFile } from '@mabelguide/sdk';
import { fillSolid, Grid, Squares } from './collision.js';
import type { Triangle, Vec3 } from './files.js';
import { groundAt } from './floors.js';

/*
 * The ground under what is pinned where the walkable floor stops short of it (DES-61). That floor is the one the game's
 * enemies find their way on, and it leaves out ledges and corners a player can stand on, with something lying there: on the map
 * its pin would float over nothing. What is solid there is in the block's collision. So from each such spot the way to
 * the walkable floor is looked for, a body's width at a time, and the ground along it is drawn too; with none found, the ground at
 * the spot alone. It is cut to a few metres about the way: how much further the solid ground goes tells nothing of where to go.
 */

/** Floor this far from a spot, and this near its height, is under it. */
const BESIDE = 0.75;
const LEVEL = 2.5;
/** The way is looked for in squares of this side, this far out, in metres. */
const SQUARE = 0.5;
const FURTHEST = 30;
/** A step up or down on the way. A drop is none: which way a player comes isn't known. */
const CLIMB = 0.6;
const BODY = [0.6, 0.9, 1.2] as const;
/** Steeper than this (a normal's upward share) is a wall. */
const SLOPE = 0.7;
/** How far to each side of the way its ground is drawn. */
export const BESIDE_THE_WAY = 2.5;
/** The way is told by a place every so many squares. */
const EVERY = 3;
/** A wall that isn't there is as shut to this as to the player who doesn't know (DES-37). */
const SHUT = 1.5;
const OVER = 3;

const NOWHERE = -1;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

type Under = (x: number, y: number, z: number) => boolean;

/** Whether the walkable floor is at a place, by its triangles in squares. */
function floorUnder(floor: readonly Triangle[]): Under {
    const WIDE = 4;
    const cell = (v: number): number => Math.floor(v / WIDE);
    const squares = new Map<string, Triangle[]>();
    for (const t of floor) {
        const [xs, zs] = [t.at.map(p => cell(p[0])), t.at.map(p => cell(p[2]))];
        for (let i = Math.min(xs[0] ?? 0, xs[1] ?? 0, xs[2] ?? 0); i <= Math.max(xs[0] ?? 0, xs[1] ?? 0, xs[2] ?? 0); i++)
            for (let j = Math.min(zs[0] ?? 0, zs[1] ?? 0, zs[2] ?? 0); j <= Math.max(zs[0] ?? 0, zs[1] ?? 0, zs[2] ?? 0); j++) {
                const square = squares.get(`${i},${j}`);
                if (square) square.push(t);
                else squares.set(`${i},${j}`, [t]);
            }
    }
    return (x, y, z) =>
        (squares.get(`${cell(x)},${cell(z)}`) ?? []).some(t => {
            const ground = groundAt(t, x, z);
            return ground !== undefined && Math.abs(ground - y) <= LEVEL;
        });
}

/** The spots with no walkable floor under them, nor just beside them. */
export function spotsOff(floor: readonly Triangle[], spots: readonly Vec3[]): Vec3[] {
    const under = floorUnder(floor);
    const d = BESIDE * Math.SQRT1_2;
    const about = [[0, 0], [BESIDE, 0], [-BESIDE, 0], [0, BESIDE], [0, -BESIDE], [d, d], [d, -d], [-d, d], [-d, -d]] as const;
    return spots.filter(([x, y, z]) => !about.some(([dx, dz]) => under(x + dx, y, z + dz)));
}

/** The places on the shortest way from a spot to the walkable floor; the spot alone where there is none, none where nothing solid is under it. */
function wayFrom([x0, y0, z0]: Vec3, solid: Grid, under: Under, shut: readonly Vec3[]): Vec3[] {
    const start = solid.below(x0, z0, y0 + CLIMB);
    if (!(y0 - start <= CLIMB)) return [];
    const reach = Math.ceil(FURTHEST / SQUARE);
    const wide = 2 * reach + 1;
    const from = new Int32Array(wide * wide).fill(NOWHERE);
    const height = new Float64Array(wide * wide);
    const middle = reach * wide + reach;
    const place = (at: number): Vec3 => [x0 + ((at % wide) - reach) * SQUARE, height[at] ?? NaN, z0 + (Math.floor(at / wide) - reach) * SQUARE];
    from[middle] = middle;
    height[middle] = start;
    const queue = [middle];
    for (let n = 0; n < queue.length; n++) {
        const at = queue[n] ?? middle;
        const [x, y, z] = place(at);
        if (under(x, y, z)) {
            const way = [place(at)];
            for (let back = at, step = 1; back !== middle; step++) {
                back = from[back] ?? middle;
                if (step % EVERY === 0 || back === middle) way.push(place(back));
            }
            return way;
        }
        const [i, j] = [at % wide, Math.floor(at / wide)];
        for (const side of SIDES) {
            const [ni, nj] = [i + side[0], j + side[1]];
            const to = nj * wide + ni;
            if (ni < 0 || nj < 0 || ni >= wide || nj >= wide || from[to] !== NOWHERE) continue;
            const [nx, nz] = [x + side[0] * SQUARE, z + side[1] * SQUARE];
            const next = solid.below(nx, nz, y + CLIMB);
            if (!(y - next <= CLIMB) || solid.ahead(x, y, z, BODY, side, SQUARE, SLOPE) < Infinity) continue;
            if (shut.some(([wx, wy, wz]) => Math.hypot(wx - nx, wz - nz) < SHUT && Math.abs(wy - next) < LEVEL)) continue;
            from[to] = at;
            height[to] = next;
            queue.push(to);
        }
    }
    return [[x0, start, z0]];
}

/** What of a triangle is on the inner side of a line across the map. */
function keep(ring: readonly Vec3[], px: number, pz: number, nx: number, nz: number): Vec3[] {
    const past = (p: Vec3): number => (p[0] - px) * nx + (p[2] - pz) * nz;
    return ring.flatMap((a, i) => {
        const b = ring[(i + 1) % ring.length] ?? a;
        const [pa, pb] = [past(a), past(b)];
        const kept: Vec3[] = pa <= 0 ? [a] : [];
        if (pa <= 0 === pb <= 0) return kept;
        const share = pa / (pa - pb);
        return [...kept, [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1]), a[2] + share * (b[2] - a[2])] as const];
    });
}

const CORNERS = 8;
/** The solid ground about each place on the ways, its triangles cut to a ring round it. */
function groundAbout(places: readonly Vec3[], ground: ReadonlyArray<readonly [Vec3, Vec3, Vec3]>, piece: number): Triangle[] {
    return places.flatMap(([x, y, z]) =>
        ground.flatMap((at): Triangle[] => {
            if (at.every(p => p[0] < x - BESIDE_THE_WAY) || at.every(p => p[0] > x + BESIDE_THE_WAY) || at.every(p => p[2] < z - BESIDE_THE_WAY) || at.every(p => p[2] > z + BESIDE_THE_WAY)) return [];
            let ring: readonly Vec3[] = at;
            for (let i = 0; i < CORNERS && ring.length > 0; i++) {
                const [nx, nz] = [Math.cos((2 * Math.PI * i) / CORNERS), Math.sin((2 * Math.PI * i) / CORNERS)];
                ring = keep(ring, x + nx * BESIDE_THE_WAY, z + nz * BESIDE_THE_WAY, nx, nz);
            }
            const [first] = ring;
            if (!first || ring.some(p => Math.abs(p[1] - y) > LEVEL)) return [];
            return ring.slice(2).flatMap((c, i) => {
                const b = ring[i + 1];
                return b ? [{ at: [first, b, c] as const, piece }] : [];
            });
        }),
    );
}

/** Ground to draw beside the walkable `floor`, so that no spot is over nothing the disc has ground at. */
export function groundUnder(floor: readonly Triangle[], spots: readonly Vec3[], { msb, hkx }: { readonly msb: Uint8Array; readonly hkx: InputFile }, shut: readonly Vec3[]): Triangle[] {
    const off = spotsOff(floor, spots);
    if (off.length === 0) return [];
    const squares = Squares.about(off, FURTHEST);
    for (const [x, y, z] of off) squares.wantAbout(x, y + OVER, z, FURTHEST);
    const solid = new Grid(squares);
    fillSolid(msb, hkx.read(0, hkx.size), solid);
    const under = floorUnder(floor);
    /* a piece of its own a spot: each is apart from the disc's */
    return off.flatMap((spot, i) => {
        const way = wayFrom(spot, solid, under, shut);
        return way.length === 0 ? [] : groundAbout(way, solid.levelAbout(way, BESIDE_THE_WAY, SLOPE), -1 - i);
    });
}
