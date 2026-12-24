import { encodeHeights, type Condition, type FloorplanDrawingOutput, type FloorplanLayer, type MapLandmark, type MapLayer } from '@gameslate/sdk';
import { PIN_CATEGORIES } from '../pin-categories.js';
import type { WayKind } from '../ways.js';
import { bounds, cutFloors, groundAt, heightOf, partAt } from './floors.js';
import type { Triangle, Vec3 } from './files.js';

/*
 * A block's map, from above: x to the right and z up the page, as the game's own walks showed
 * (README, Verification). Every floor's drawing holds the whole block, so a way off this floor is
 * never cut short: the ground above it is drawn first, under everything, then the floors below it,
 * darker the lower, then the floor itself, lighter where it is higher. So a wall walk never hides the
 * hall it runs over, and the hall shows, dark, from the walk.
 *
 * Beside it goes the ground itself, each triangle with its heights, and the app shades that by its
 * height relative to the player instead (the core's MAP-65 to MAP-92): the drawing's own greys are what
 * an app without that, or a device without WebGL2, shows. The ground above a floor stays out of its
 * heights, so it can't cover the player: the app shows its outline, where nothing drawn lies under it.
 */

export const VIEW_W = 1000;
export const VIEW_H = 950;
const MARGIN = 80;
/** A block narrower than this is framed as if it were this wide. */
const MIN_SPAN = 40;

/** The player's floor, lowest ground first: each keeps the marker's white edge at 3:1 or more, as
 * gameslate-dreamcast's maps do. */
export const FLOOR_SHADES = ['#4d5464', '#565d6e', '#5f6678', '#697083', '#737a8d', '#7d8496'] as const;
/** The floors below it, the nearest first. */
export const BELOW_SHADES = ['#383d49', '#31353f', '#2b2f38', '#262930', '#22252b'] as const;
/** The ground above it, seen only where nothing lies under it. */
export const ABOVE_SHADE = '#878ea0';
/** The edge of the ground: a wall or a drop. */
export const FLOOR_EDGE = '#dfe8fa';
export const OTHER_EDGE = '#59606f';
const FLOOR_EDGE_WIDTH = 1.4;
const OTHER_EDGE_WIDTH = 0.8;
/** The shaded ground's outline, drawn under it: it keeps the darkest ground apart from the page. */
export const SHADED_EDGE = '#6e7586';
const SHADED_EDGE_WIDTH = 2;
/** The height difference where the app's grey stops changing, in metres. */
export const HEIGHTS_REACH = 30;
/** A fill's own colour round it closes the hairline between two fills that touch. */
const SEAM_WIDTH = 1;
const HYSTERESIS_MS = 500;

const round = (x: number, places: number): number => {
    const k = 10 ** places;
    return Math.round(x * k) / k;
};

export interface Frame {
    readonly scale: number;
    readonly tx: number;
    readonly ty: number;
}

/** The whole block and the `spots` pinned on it, centred, at the largest scale that fits. */
export function frameOf(floor: readonly Triangle[], spots: readonly Vec3[] = []): Frame {
    const corners = [...floor.flatMap(t => t.at), ...spots];
    const [x0, x1] = bounds(corners.map(p => p[0]));
    const [z0, z1] = bounds(corners.map(p => p[2]));
    if (x0 > x1) throw new Error('no ground to frame');
    const scale = round(Math.min((VIEW_W - 2 * MARGIN) / Math.max(x1 - x0, MIN_SPAN), (VIEW_H - 2 * MARGIN) / Math.max(z1 - z0, MIN_SPAN)), 6);
    return { scale, tx: round(VIEW_W / 2 - (scale * (x0 + x1)) / 2, 2), ty: round(VIEW_H / 2 + (scale * (z0 + z1)) / 2, 2) };
}

type Point = readonly [number, number];
/* a map point is a whole number of tenths, so corners that meet are the same */
const TENTHS = 10;
const onMap = (f: Frame, [x, , z]: Vec3): Point => [Math.round((f.scale * x + f.tx) * TENTHS), Math.round((f.ty - f.scale * z) * TENTHS)];
const text = ([u, v]: Point): string => `${u / TENTHS},${v / TENTHS}`;

/** The outline of triangles together, each side two of them share left out: a path for a nonzero fill. */
export function outline(f: Frame, triangles: readonly Triangle[]): string {
    /* every triangle goes round the same way, so a shared side runs both ways and cancels */
    const from = new Map<string, Map<string, number>>();
    const count = (a: string, b: string): number => from.get(a)?.get(b) ?? 0;
    const add = (a: string, b: string, n: number): void => {
        const ends = from.get(a) ?? new Map<string, number>();
        from.set(a, ends);
        if (n > 0) ends.set(b, n);
        else ends.delete(b);
    };
    for (const { at } of triangles) {
        const [p, q, r] = [onMap(f, at[0]), onMap(f, at[1]), onMap(f, at[2])];
        const area = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]);
        if (area === 0) continue;
        const ring = (area > 0 ? [p, q, r] : [p, r, q]).map(text);
        ring.forEach((a, i) => {
            const b = ring[(i + 1) % ring.length] ?? a;
            if (count(b, a) > 0) add(b, a, count(b, a) - 1);
            else add(a, b, count(a, b) + 1);
        });
    }
    let path = '';
    for (const [start, ends] of from) {
        while (ends.size > 0) {
            const loop = [start];
            let at = start;
            do {
                const next = from.get(at)?.keys().next().value;
                /* as many sides leave a corner as reach it, so a way round always closes */
                if (next === undefined) throw new Error('an outline did not close');
                add(at, next, count(at, next) - 1);
                at = next;
                if (at !== start) loop.push(at);
            } while (at !== start);
            path += `M${loop.join('L')}Z`;
        }
    }
    return path;
}

/* ground this near past an edge, and this near its height, goes on: two pieces meet there */
const PAST_EDGE = 0.2;
const STEP = 1;
const BUCKET = 4;
/** Corners nearer than this are one. */
const SAME = 100;

const cross = (a: Vec3, b: Vec3, x: number, z: number): number => (b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0]);
/** A side is looked past every so many units: another piece may meet only some of it. */
const STRETCH = 0.5;

/** Each triangle's sides where the ground ends: no other triangle shares them or goes on past them. */
export function openSides(floor: readonly Triangle[]): Map<Triangle, Array<readonly [Vec3, Vec3]>> {
    const corner = (p: Vec3): string => p.map(v => Math.round(v * SAME)).join();
    const side = (a: Vec3, b: Vec3): string => [corner(a), corner(b)].sort().join('|');
    const shared = new Map<string, number>();
    const buckets = new Map<string, Triangle[]>();
    const sidesOf = ({ at: [a, b, c] }: Triangle): Array<readonly [Vec3, Vec3, Vec3]> => [
        [a, b, c],
        [b, c, a],
        [c, a, b],
    ];
    for (const t of floor) {
        for (const [a, b] of sidesOf(t)) shared.set(side(a, b), (shared.get(side(a, b)) ?? 0) + 1);
        const cell = (i: 0 | 2, pick: (...v: number[]) => number): number => Math.floor(pick(t.at[0][i], t.at[1][i], t.at[2][i]) / BUCKET);
        for (let i = cell(0, Math.min); i <= cell(0, Math.max); i++)
            for (let j = cell(2, Math.min); j <= cell(2, Math.max); j++) {
                const bucket = buckets.get(`${i},${j}`);
                if (bucket) bucket.push(t);
                else buckets.set(`${i},${j}`, [t]);
            }
    }
    /* whether other ground goes on at a side's height just past it, `share` of the way along */
    const goesOn = (t: Triangle, [a, b, inside]: readonly [Vec3, Vec3, Vec3], share: number): boolean => {
        const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
        const out = Math.sign(cross(a, b, inside[0], inside[2])) * (PAST_EDGE / Math.hypot(dx, dz));
        const [x, y, z] = [a[0] + share * dx + dz * out, a[1] + share * (b[1] - a[1]), a[2] + share * dz - dx * out];
        return (buckets.get(`${Math.floor(x / BUCKET)},${Math.floor(z / BUCKET)}`) ?? []).some(o => {
            const ground = o === t ? undefined : groundAt(o, x, z);
            return ground !== undefined && Math.abs(ground - y) <= STEP;
        });
    };
    /* the stretches of a side with nothing past them */
    const open = (t: Triangle, side: readonly [Vec3, Vec3, Vec3]): Array<readonly [Vec3, Vec3]> => {
        const [a, b] = side;
        const parts = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / STRETCH); /* 0 for an upright side: no line from above */
        const at = (i: number): Vec3 => {
            const share = i / parts;
            return [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1]), a[2] + share * (b[2] - a[2])];
        };
        const out: Array<readonly [Vec3, Vec3]> = [];
        let from: number | null = null;
        for (let i = 0; i <= parts; i++) {
            const isOpen = i < parts && !goesOn(t, side, (i + 0.5) / parts);
            if (isOpen) from ??= i;
            else if (from !== null) {
                out.push([at(from), at(i)]);
                from = null;
            }
        }
        return out;
    };
    return new Map(floor.map(t => [t, sidesOf(t).filter(([a, b]) => shared.get(side(a, b)) === 1).flatMap(s => open(t, s))]));
}

interface Group {
    readonly triangles: Triangle[];
    readonly fill: string;
    readonly edge: string;
    readonly edgeWidth: number;
}

/* bottom to top: the floors above, the highest first; those below, the lowest first; then this one */
function groupsFor(bands: readonly Triangle[][], shown: number): Group[] {
    const other = (fill: string) => (triangles: Triangle[]): Group => ({ triangles, fill, edge: OTHER_EDGE, edgeWidth: OTHER_EDGE_WIDTH });
    const above = bands.slice(shown + 1).reverse().map(other(ABOVE_SHADE));
    const below = bands.slice(0, shown).map((triangles, i) => other(BELOW_SHADES[Math.min(shown - i, BELOW_SHADES.length) - 1] ?? BELOW_SHADES[0])(triangles));
    const own = bands[shown] ?? [];
    const heights = own.map(t => heightOf(t.at));
    const [low, high] = bounds(heights);
    const shade = (y: number): number => (high > low ? Math.min(FLOOR_SHADES.length - 1, Math.floor(((y - low) / (high - low)) * FLOOR_SHADES.length)) : FLOOR_SHADES.length >> 1);
    const shades = FLOOR_SHADES.map((fill, i): Group => ({ triangles: own.filter(t => shade(heightOf(t.at)) === i), fill, edge: FLOOR_EDGE, edgeWidth: FLOOR_EDGE_WIDTH }));
    return [...above, ...below, ...shades].filter(g => g.triangles.length > 0);
}

type Side = readonly [Vec3, Vec3];

/** The ground as the app shades it: x and y in the drawing's units, heights in metres. Its open sides go as the walls, which
 * the app draws as a light line where they are near the player's height (the core's MAP-69): where the ground they are on ends. */
export function heightsOf(f: Frame, ground: readonly Triangle[], ends: readonly Side[]): NonNullable<FloorplanDrawingOutput['heights']> {
    const onPage = ([x, , z]: Vec3): [number, number] => [f.scale * x + f.tx, f.ty - f.scale * z];
    return {
        data: encodeHeights({
            triangles: ground.map(({ at }) => at.flatMap(p => [...onPage(p), p[1]])),
            walls: ends.map(([a, b]) => [...onPage(a), ...onPage(b), Math.min(a[1], b[1]), Math.max(a[1], b[1])]),
        }),
        reach: HEIGHTS_REACH,
    };
}

export interface BlockMap {
    readonly drawings: ReadonlyArray<{ id: string; drawing: FloorplanDrawingOutput }>;
    readonly layers: MapLayer[];
    readonly unparted: number;
}

/* three points of the frame, for the app to recover the world from the pins alone */
function calibration(f: Frame, y: number): MapLandmark[] {
    const spots: Point[] = [
        [250, 250],
        [750, 250],
        [500, 700],
    ];
    return spots.map(([u, v], i) => ({
        id: `ref_${i}`,
        label: `Reference ${i + 1}`,
        world: [round((u - f.tx) / f.scale, 2), round(y, 2), round((f.ty - v) / f.scale, 2)],
        kind: 'calibration',
        spoilerFree: false,
    }));
}

const pinAt = ([x, y, z]: Vec3) => ({ world: [round(x, 2), round(y, 2), round(z, 2)] satisfies Vec3, kind: 'poi' as const });

/** A treasure's pin, by its own number, not its place in the list: the player's marks are kept by this id.
 * What it holds isn't said, nor how many a part has: the label is one word (DES-23). */
export const treasurePin = (id: number, at: Vec3, taken: Condition): MapLandmark => ({
    ...pinAt(at),
    id: `treasure-${id}`,
    label: 'Treasure',
    category: PIN_CATEGORIES.treasures,
    collectedBy: taken,
});

/** An archstone's pin: not on the map while `hiddenWhen` holds (DES-25). */
export const archstonePin = ({ id, hiddenWhen }: { readonly id: string; readonly hiddenWhen?: Condition }, at: Vec3): MapLandmark => ({
    ...pinAt(at),
    id,
    label: 'Archstone',
    category: PIN_CATEGORIES.archstones,
    ...(hiddenWhen ? { hiddenWhen } : {}),
});

const WAY_CATEGORY: Readonly<Record<WayKind, Pick<MapLandmark, 'category'>>> = {
    doors: { category: PIN_CATEGORIES.doors },
    fog: { category: PIN_CATEGORIES.fog },
    levers: { category: PIN_CATEGORIES.levers },
    climbs: { category: PIN_CATEGORIES.climbs },
};

/** A way's pin: its label says what it is, not where it goes (DES-34), and `opened` when it is open, where the game
 * keeps that (DES-33). */
export const wayPin = (
    { id, kind, label, opened, hiddenWhen }: { readonly id: string; readonly kind: WayKind; readonly label: string; readonly opened?: Condition | undefined; readonly hiddenWhen?: Condition | undefined },
    at: Vec3,
): MapLandmark => ({ ...pinAt(at), id, label, ...WAY_CATEGORY[kind], ...(opened ? { collectedBy: opened } : {}), ...(hiddenWhen ? { hiddenWhen } : {}) });

/** A ladder's ends, and the id its pins are kept by. */
export interface LadderEnds {
    readonly id: string;
    readonly top: Vec3;
    readonly bottom: Vec3;
}

/* one pin where both ends are on one level: two would lie on each other */
function ladderPins({ id, top, bottom }: LadderEnds, levelOf: (y: number) => number): MapLandmark[] {
    const pin = (end: string, label: string, at: Vec3) => wayPin({ id: `${id}${end}`, kind: 'climbs', label }, at);
    if (levelOf(top[1]) === levelOf(bottom[1])) return [pin('', 'Ladder', bottom)];
    return [pin('-top', 'Ladder Down', top), pin('-bottom', 'Ladder Up', bottom)];
}

/* a jump off the top or a fall off the bottom is still that floor */
const BEYOND = 100;

/** A block's floors, lowest first, each with its drawing. */
export function blockMap(id: string, name: string, whole: readonly Triangle[], placed: readonly MapLandmark[] = [], ladders: readonly LadderEnds[] = []): BlockMap {
    const { cuts, unparted } = cutFloors(whole);
    const floor = cuts.reduce(partAt, whole);
    const f = frameOf(floor, [...placed.map(p => p.world), ...ladders.flatMap(l => [l.top, l.bottom])]);
    const sides = openSides(floor);
    const heights = floor.map(t => heightOf(t.at));
    const [low, high] = bounds(heights);
    const edges = [low - BEYOND, ...cuts, high + BEYOND];
    const ranges = cuts.concat(high).map((_, i): [number, number] => [edges[i] ?? low, edges[i + 1] ?? high]);
    const onLevel = (y: number, [from, to]: readonly [number, number]): boolean => y >= from && y < to;
    const pins = [...placed, ...ladders.flatMap(l => ladderPins(l, y => ranges.findIndex(range => onLevel(y, range))))];
    const bands = ranges.map(([from, to]) => floor.filter(t => heightOf(t.at) >= from && heightOf(t.at) < to));
    const edgesOf = (triangles: readonly Triangle[], stroke: string, strokeWidth: number): FloorplanLayer[] => {
        const line = triangles.flatMap(t => sides.get(t) ?? []).map(([a, b]) => `M${text(onMap(f, a))}L${text(onMap(f, b))}`).join('');
        return line ? [{ stroke, strokeWidth, lineCap: 'round', paths: [line] }] : [];
    };
    const layersFor = ({ triangles, fill, edge, edgeWidth }: Group): FloorplanLayer[] => {
        const path = outline(f, triangles);
        return [{ fill, fillRule: 'nonzero', paths: [path] }, { stroke: fill, strokeWidth: SEAM_WIDTH, paths: [path] }, ...edgesOf(triangles, edge, edgeWidth)];
    };
    const drawingOf = (shown: number): FloorplanDrawingOutput => {
        const ground = bands.slice(0, shown + 1).flat();
        return {
            width: VIEW_W,
            height: VIEW_H,
            layers: [
                ...edgesOf(bands.slice(shown + 1).flat(), OTHER_EDGE, OTHER_EDGE_WIDTH),
                ...edgesOf(ground, SHADED_EDGE, SHADED_EDGE_WIDTH),
                ...groupsFor(bands, shown).flatMap(layersFor).map((l): FloorplanLayer => ({ ...l, ground: true })),
            ],
            heights: heightsOf(f, ground, ground.flatMap(t => sides.get(t) ?? [])),
        };
    };
    const floorId = (i: number): string => `${id}.${i + 1}`;
    return {
        unparted,
        drawings: bands.map((_, i) => ({ id: floorId(i), drawing: drawingOf(i) })),
        layers: ranges.map((yRange, i) => ({
            id: floorId(i),
            name: ranges.length > 1 ? `Level ${i + 1}` : name,
            priority: i + 1,
            rooms: [],
            yRange,
            svg: `maps/${floorId(i)}.svg`,
            affine: [f.scale, 0, f.tx, 0, -f.scale, f.ty],
            /* a position's bearing is already the page's: up is z, clockwise (source.ts) */
            headingOffsetDeg: 0,
            headingSign: 1,
            landmarks: [
                ...calibration(f, (bands[i] ?? []).map(t => heightOf(t.at))[0] ?? low),
                /* on the floor its height is in, as the player is */
                ...pins.filter(({ world: [, y] }) => onLevel(y, yRange)),
            ],
        })),
    };
}

export const MAP_HYSTERESIS_MS = HYSTERESIS_MS;
