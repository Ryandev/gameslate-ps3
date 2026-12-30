import { encodeHeights, type Condition, type FloorplanDrawingOutput, type FloorplanLayer, type MapLandmark, type MapLayer } from '@mabelguide/sdk';
import type { NexusStone } from '../nexus.js';
import { PIN_CATEGORIES } from '../pin-categories.js';
import { nameOf, stepGoal, type PersonPlace, type StepSpot } from '../step-places.js';
import type { WayKind } from '../ways.js';
import { bounds, cutFloors, groundAt, heightOf, partAt } from './floors.js';
import type { Collision, EdgeKind, End, Side } from './collision.js';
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
 * mabelguide-dreamcast's maps do. */
export const FLOOR_SHADES = ['#4d5464', '#565d6e', '#5f6678', '#697083', '#737a8d', '#7d8496'] as const;
/** The floors below it, the nearest first. */
export const BELOW_SHADES = ['#383d49', '#31353f', '#2b2f38', '#262930', '#22252b'] as const;
/** The ground above it, seen only where nothing lies under it. */
export const ABOVE_SHADE = '#878ea0';
/** The edge of the ground: a wall or a drop. */
export const FLOOR_EDGE = '#dfe8fa';
/** Another floor's edge over its own fill, for a device that can't shade: Hybrid draws none of these. */
export const OTHER_EDGE = '#59606f';
/** How strong another floor's lines are, in FLOOR_EDGE's ink. By opacity, not a dimmer colour: Hybrid inks every line alike and
 * keeps only its opacity. On the app's dark page they look as OTHER_EDGE and SHADED_EDGE do. */
export const ABOVE_EDGE_OPACITY = 0.34;
export const BELOW_EDGE_OPACITY = 0.45;
const FLOOR_EDGE_WIDTH = 1.4;
const OTHER_EDGE_WIDTH = 0.8;
/** The shown floor's outline, drawn under its shaded ground: it keeps the darkest ground apart from the page. A colour, so that
 * Hybrid, which draws no `walls` line, has this one at full strength. */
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
export function openSides(floor: readonly Triangle[]): Map<Triangle, Side[]> {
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
    const open = (t: Triangle, side: readonly [Vec3, Vec3, Vec3]): Side[] => {
        const [a, b, inside] = side;
        const long = Math.hypot(b[0] - a[0], b[2] - a[2]) * Math.sign(cross(a, b, inside[0], inside[2]));
        /* a triangle seen edge-on from above has no way off it: what its sides end at can't be told */
        const off = long === 0 ? ([0, 0] as const) : ([(b[2] - a[2]) / long, (a[0] - b[0]) / long] as const);
        const parts = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / STRETCH); /* 0 for an upright side: no line from above */
        const at = (i: number): Vec3 => {
            const share = i / parts;
            return [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1]), a[2] + share * (b[2] - a[2])];
        };
        const out: Side[] = [];
        let from: number | null = null;
        for (let i = 0; i <= parts; i++) {
            const isOpen = i < parts && !goesOn(t, side, (i + 0.5) / parts);
            if (isOpen) from ??= i;
            else if (from !== null) {
                out.push([at(from), at(i), off]);
                from = null;
            }
        }
        return out;
    };
    return new Map(floor.map(t => [t, sidesOf(t).filter(([a, b]) => shared.get(side(a, b)) === 1).flatMap(s => open(t, s))]));
}

interface Group {
    readonly triangles: readonly Triangle[];
    readonly fill: string;
    /** the shown floor's own has its lines over all of it instead */
    readonly edge?: string;
}

/* bottom to top: the floors above, the highest first; those below, the lowest first; then this one */
function groupsFor(bands: ReadonlyArray<readonly Triangle[]>, shown: number): Group[] {
    const other = (fill: string) => (triangles: readonly Triangle[]): Group => ({ triangles, fill, edge: OTHER_EDGE });
    const above = bands.slice(shown + 1).reverse().map(other(ABOVE_SHADE));
    const below = bands.slice(0, shown).map((triangles, i) => other(BELOW_SHADES[Math.min(shown - i, BELOW_SHADES.length) - 1] ?? BELOW_SHADES[0])(triangles));
    const own = bands[shown] ?? [];
    const heights = own.map(t => heightOf(t.at));
    const [low, high] = bounds(heights);
    const shade = (y: number): number => (high > low ? Math.min(FLOOR_SHADES.length - 1, Math.floor(((y - low) / (high - low)) * FLOOR_SHADES.length)) : FLOOR_SHADES.length >> 1);
    const shades = FLOOR_SHADES.map((fill, i): Group => ({ triangles: own.filter(t => shade(heightOf(t.at)) === i), fill }));
    return [...above, ...below, ...shades].filter(g => g.triangles.length > 0);
}

type Line = readonly [Vec3, Vec3];

/* Lengths of the drawing, not of the world: a whole part's map on a phone has about 2.5 of them to a pixel. */
/** A drop's ticks: how far apart, and how long. */
export const TICK_EVERY = 10;
export const TICK_LONG = 7;
/** A wall's second line, this far behind the first, and never further than WALL_DEEP metres: a thin wall has ground behind it. */
export const WALL_THICK = 2.4;
const WALL_DEEP = 0.45;
/** A drop shorter than this, in metres, is a gap between two things: it stays a plain line. */
const SHORTEST_DROP = 1;

const moved = (p: Vec3, [dx, dz]: Side[2], by: number): Vec3 => [p[0] + dx * by, p[1], p[2] + dz * by];
const lengthOf = ([a, b]: Side): number => Math.hypot(b[0] - a[0], b[2] - a[2]);

/** Sides that go on from one another, in order, each run from one end to the other. */
export function runsOf(sides: readonly Side[]): Side[][] {
    const corner = (p: Vec3): string => p.map(v => Math.round(v * SAME)).join();
    const ends = new Map<string, number[]>();
    sides.forEach(([a, b], i) => [a, b].forEach(p => ends.set(corner(p), [...(ends.get(corner(p)) ?? []), i])));
    const left = new Set(sides.keys());
    /* the run from a side's end `b` on, each side turned to follow the last */
    const onFrom = (from: Vec3): Side[] => {
        const run: Side[] = [];
        for (let at = from; ; ) {
            const next = (ends.get(corner(at)) ?? []).find(i => left.has(i));
            const side = next === undefined ? undefined : sides[next];
            if (next === undefined || !side) return run;
            left.delete(next);
            const [a, b, off] = side;
            const turned: Side = corner(a) === corner(at) ? side : [b, a, off];
            run.push(turned);
            at = turned[1];
        }
    };
    return sides.flatMap((side, i) => {
        if (!left.delete(i)) return [];
        const after = onFrom(side[1]);
        const before = onFrom(side[0]).map(([a, b, off]): Side => [b, a, off]).reverse();
        return [[...before, side, ...after]];
    });
}

/** The marks of a drop: its edge, and ticks off it, as a map draws a cliff. */
function dropLines(scale: number, run: readonly Side[]): Line[] {
    const whole = run.reduce((sum, side) => sum + lengthOf(side), 0);
    const every = TICK_EVERY / scale;
    const ticks = Math.max(1, Math.round(whole / every));
    const lines: Line[] = run.map(([a, b]) => [a, b]);
    let [done, before] = [0, 0];
    for (const side of run) {
        const [a, b, off] = side;
        const long = lengthOf(side);
        for (; done < ticks && ((done + 0.5) * whole) / ticks <= before + long; done++) {
            const share = (((done + 0.5) * whole) / ticks - before) / long;
            const foot: Vec3 = [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1]), a[2] + share * (b[2] - a[2])];
            lines.push([foot, moved(foot, off, TICK_LONG / scale)]);
        }
        before += long;
    }
    return lines;
}

/** What each end of the ground is drawn as: a wall is two lines, as a floor plan's are, a drop a line with ticks off it, as a
 * map's cliff, and one that can't be told a line alone. */
export function linesOf(scale: number, ends: readonly End[]): Line[] {
    const of = (kind: EdgeKind): Side[] => ends.flatMap(e => (e.kind === kind ? [e.side] : []));
    const deep = Math.min(WALL_THICK / scale, WALL_DEEP);
    const drops = runsOf(of('drop')).flatMap(run => (run.reduce((sum, side) => sum + lengthOf(side), 0) < SHORTEST_DROP ? run.map(([a, b]): Line => [a, b]) : dropLines(scale, run)));
    return [
        ...of('unknown').map(([a, b]): Line => [a, b]),
        ...of('wall').flatMap(([a, b, off]): Line[] => [[a, b], [moved(a, off, deep), moved(b, off, deep)]]),
        ...drops,
    ];
}

/** The ground as the app shades it: x and y in the drawing's units, heights in metres. The lines at its ends go as the walls,
 * which the app draws where they are near the player's height (the core's MAP-69): where the ground they are on ends. */
export function heightsOf(f: Frame, ground: readonly Triangle[], lines: readonly Line[]): NonNullable<FloorplanDrawingOutput['heights']> {
    const onPage = ([x, , z]: Vec3): [number, number] => [f.scale * x + f.tx, f.ty - f.scale * z];
    return {
        data: encodeHeights({
            triangles: ground.map(({ at }) => at.flatMap(p => [...onPage(p), p[1]])),
            walls: lines.map(([a, b]) => [...onPage(a), ...onPage(b), Math.min(a[1], b[1]), Math.max(a[1], b[1])]),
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

/** A stone of the Nexus: named for the world it leads to, which its card opens. Next marks it while the step is to go there, and
 * while the step is anywhere in that world (`standsFor`), since this is the way (DES-66). It stands in the Nexus, not in that
 * world, so its own rule says when it is named. */
export const nexusStonePin = ({ pinId, name, parts: [first, ...later], revealWhen }: NexusStone, at: Vec3): MapLandmark => ({
    ...pinAt(at),
    id: pinId,
    label: `Archstone to ${name}`,
    category: PIN_CATEGORIES.archstones,
    area: 'the-nexus',
    opensPlace: first,
    standsFor: later,
    ...stepGoal(pinId),
    ...(revealWhen ? { revealWhen } : {}),
});

/* a stone this much higher than the lowest, in metres, is on the level over the hall's */
const A_LEVEL_UP = 5;
/** A stone up the stairs is on the hall's level too, over the same spot: whoever stands in the hall sees all five, and which is next. */
export const seenFromHall = (stones: readonly MapLandmark[]): MapLandmark[] => {
    const [hall] = bounds(stones.map(p => p.world[1]));
    return stones.filter(({ world: [, y] }) => y - hall > A_LEVEL_UP).map(p => ({ ...p, id: `${p.id}-below`, label: `${p.label}, up the stairs`, world: [p.world[0], hall, p.world[2]] }));
};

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
): MapLandmark => ({ ...pinAt(at), id, label, ...WAY_CATEGORY[kind], ...stepGoal(id), ...(opened ? { collectedBy: opened } : {}), ...(hiddenWhen ? { hiddenWhen } : {}) });

/** Where somebody of Missions stands: named once their errand's row is, and off the map once nobody is there to go to. */
export const personPin = (place: PersonPlace, at: Vec3): MapLandmark => ({
    ...pinAt(at),
    kind: 'npc',
    id: place.pinId,
    label: nameOf(place),
    category: PIN_CATEGORIES.people,
    ...stepGoal(place.pinId),
    ...(place.revealWhen ? { revealWhen: place.revealWhen } : {}),
    ...(place.hiddenWhen ? { hiddenWhen: place.hiddenWhen } : {}),
});

/** Where a step sends the player to somebody without a name. */
export const stepSpotPin = ({ pinId, label }: StepSpot, at: Vec3): MapLandmark => ({ ...pinAt(at), kind: 'poi', id: pinId, label, ...stepGoal(pinId) });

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

/** A block's ground as every drawing of it is laid out: its levels, lowest first, and the one frame they share. */
export interface Ground {
    readonly frame: Frame;
    readonly floor: readonly Triangle[];
    /** each level's heights, from its lowest up to where the next begins */
    readonly ranges: ReadonlyArray<readonly [number, number]>;
    /** each level's own ground */
    readonly bands: ReadonlyArray<readonly Triangle[]>;
    readonly unparted: number;
}

export function groundOf(whole: readonly Triangle[], placed: readonly MapLandmark[] = [], ladders: readonly LadderEnds[] = []): Ground {
    /* where the walkable floor parts, whatever ground was added to it (spot-ground.ts numbers its pieces below 0): the levels stay where they were */
    const { cuts, unparted } = cutFloors(whole.filter(t => t.piece >= 0));
    const floor = cuts.reduce(partAt, whole);
    const [low, high] = bounds(floor.map(t => heightOf(t.at)));
    const edges = [low - BEYOND, ...cuts, high + BEYOND];
    const ranges = cuts.concat(high).map((_, i): [number, number] => [edges[i] ?? low, edges[i + 1] ?? high]);
    return {
        frame: frameOf(floor, [...placed.map(p => p.world), ...ladders.flatMap(l => [l.top, l.bottom])]),
        floor,
        ranges,
        bands: ranges.map(([from, to]) => floor.filter(t => heightOf(t.at) >= from && heightOf(t.at) < to)),
        unparted,
    };
}

/** A level's id, which its drawing, its picture and its place in the map all go by. */
export const levelId = (block: string, level: number): string => `${block}.${level + 1}`;

/** A block's floors, lowest first, each with its drawing. */
export function blockMap(
    id: string,
    name: string,
    whole: readonly Triangle[],
    placed: readonly MapLandmark[] = [],
    ladders: readonly LadderEnds[] = [],
    collisionOf?: (sides: readonly Side[]) => Collision | undefined,
): BlockMap {
    const { frame: f, floor, ranges, bands, unparted } = groundOf(whole, placed, ladders);
    const sides = openSides(floor);
    const collision = collisionOf?.([...sides.values()].flat());
    const ends = new Map(floor.map(t => [t, collision ? collision.sorted(sides.get(t) ?? []) : (sides.get(t) ?? []).map((side): End => ({ kind: 'unknown', side }))]));
    const closed = (collision?.closed ?? []).map((side): End => ({ kind: 'wall', side }));
    const [low, high] = bounds(floor.map(t => heightOf(t.at)));
    const onLevel = (y: number, [from, to]: readonly [number, number]): boolean => y >= from && y < to;
    const pins = [...placed, ...ladders.flatMap(l => ladderPins(l, y => ranges.findIndex(range => onLevel(y, range))))];
    const edgesOf = (triangles: readonly Triangle[], look: Pick<FloorplanLayer, 'stroke' | 'strokeWidth' | 'strokeOpacity'>): FloorplanLayer[] => {
        const line = triangles.flatMap(t => sides.get(t) ?? []).map(([a, b]) => `M${text(onMap(f, a))}L${text(onMap(f, b))}`).join('');
        return line ? [{ ...look, lineCap: 'round', paths: [line] }] : [];
    };
    const linesFrom = (triangles: readonly Triangle[], [from, to]: readonly [number, number]): Line[] =>
        linesOf(f.scale, [...triangles.flatMap(t => ends.get(t) ?? []), ...closed.filter(({ side: [[, y]] }) => y >= from && y < to)]);
    const layersFor = ({ triangles, fill, edge }: Group): FloorplanLayer[] => {
        const path = outline(f, triangles);
        return [{ fill, fillRule: 'nonzero', paths: [path] }, { stroke: fill, strokeWidth: SEAM_WIDTH, paths: [path] }, ...(edge ? edgesOf(triangles, { stroke: edge, strokeWidth: OTHER_EDGE_WIDTH }) : [])];
    };
    const drawingOf = (shown: number): FloorplanDrawingOutput => {
        const ground = bands.slice(0, shown + 1).flat();
        const [lowest] = ranges[0] ?? [low];
        const [bottom, top] = ranges[shown] ?? [low, high];
        const own = linesFrom(bands[shown] ?? [], [bottom, top]).map(([a, b]) => `M${text(onMap(f, a))}L${text(onMap(f, b))}`).join('');
        return {
            width: VIEW_W,
            height: VIEW_H,
            layers: [
                ...edgesOf(bands.slice(shown + 1).flat(), { stroke: FLOOR_EDGE, strokeWidth: OTHER_EDGE_WIDTH, strokeOpacity: ABOVE_EDGE_OPACITY }),
                ...edgesOf(bands.slice(0, shown).flat(), { stroke: FLOOR_EDGE, strokeWidth: SHADED_EDGE_WIDTH, strokeOpacity: BELOW_EDGE_OPACITY }),
                ...edgesOf(bands[shown] ?? [], { stroke: SHADED_EDGE, strokeWidth: SHADED_EDGE_WIDTH }),
                ...groupsFor(bands, shown).flatMap(layersFor).map((l): FloorplanLayer => ({ ...l, ground: true })),
                ...(own ? [{ stroke: FLOOR_EDGE, strokeWidth: FLOOR_EDGE_WIDTH, lineCap: 'round' as const, walls: true as const, paths: [own] }] : []),
            ],
            heights: heightsOf(f, ground, linesFrom(ground, [lowest, top])),
        };
    };
    const floorId = (i: number): string => levelId(id, i);
    return {
        unparted,
        drawings: bands.map((_, i) => ({ id: floorId(i), drawing: drawingOf(i) })),
        layers: ranges.map((yRange, i) => ({
            id: floorId(i),
            name: ranges.length > 1 ? `Level ${i + 1}` : name,
            priority: i + 1,
            rooms: [],
            yRange: [yRange[0], yRange[1]],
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
