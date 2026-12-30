import { MapLayerSchema, decodeHeights, floorplanToSvg, isValidAssetOutput, selectMapLayer, worldToMapPoint, type MapLayer } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { fakeBnd, fakeMsb, fakeNvm, slab, type FakeMesh } from '../fixtures/fake-disc.js';
import { readFloor } from './files.js';
import type { End } from './collision.js';
import { ABOVE_EDGE_OPACITY, ABOVE_SHADE, BELOW_EDGE_OPACITY, BELOW_SHADES, FLOOR_EDGE, FLOOR_SHADES, OTHER_EDGE, SHADED_EDGE, TICK_EVERY, TICK_LONG, VIEW_H, VIEW_W, WALL_THICK, blockMap, frameOf, linesOf, openSides, outline, treasurePin, wayPin } from './maps.js';

const floorOf = (...meshes: FakeMesh[]) =>
    readFloor(fakeMsb(meshes.map((_, i) => ({ model: `n${i}` }))), fakeBnd(meshes.map((m, i) => [`n${i}.nvm`, fakeNvm(m)])));

/* a hall, a walk over one side of it, a yard at the hall's height beside it, and a tower at the walk's */
const HALL = slab(0, 0, 40, 40, 0);
const WALK = slab(0, 30, 40, 36, 12);
const TOWER = slab(50, 0, 60, 10, 12);
const map = () => blockMap('test-place', 'Test Place', floorOf(HALL, WALK, TOWER));
const fills = (i: number) => (map().drawings[i]?.drawing.layers ?? []).flatMap(l => (l.fill ? [l.fill] : []));
const at = (x: number, y: number, z: number) => ({ x, y, z, headingDeg: 0 });

describe('DES-20: a floor’s drawing', () => {
    it('has a floor for the hall and one for the walk, by height', () => {
        const { layers } = map();
        expect(layers.map(l => l.name)).toEqual(['Level 1', 'Level 2']);
        const config = { viewBox: [VIEW_W, VIEW_H] as [number, number], hysteresisMs: 0, layers };
        expect(selectMapLayer(config, at(5, 0, 33), null, 0).layerId).toBe('test-place.1');
        expect(selectMapLayer(config, at(5, 12, 33), null, 0).layerId).toBe('test-place.2');
        /* a fall under the lowest ground is still the lowest floor */
        expect(selectMapLayer(config, at(5, -40, 33), null, 0).layerId).toBe('test-place.1');
    });
    it('is named for the place where the block is one floor', () =>
        expect(blockMap('x', 'Test Place', floorOf(HALL)).layers.map(l => l.name)).toEqual(['Test Place']));
    it('draws the ground above first, so it never hides the floor', () => {
        const all = fills(0);
        expect(all[0]).toBe(ABOVE_SHADE);
        expect(all.slice(1).every(f => FLOOR_SHADES.some(s => s === f))).toBe(true);
        expect(all.length).toBeGreaterThan(1);
    });
    it('draws the floor below under this one, darker', () => {
        const all = fills(1);
        expect(all[0]).toBe(BELOW_SHADES[0]);
        expect(all.slice(1).every(f => FLOOR_SHADES.some(s => s === f))).toBe(true);
        expect(all.length).toBeGreaterThan(1);
    });
    it('draws every floor below, darker the lower, over those above', () => {
        const three = blockMap('x', 'x', floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 40, 10, 12), slab(0, 0, 40, 5, 24)));
        const others = three.drawings.map(d => d.drawing.layers.flatMap(l => (l.fill && !FLOOR_SHADES.some(s => s === l.fill) ? [l.fill] : [])));
        expect(others).toEqual([[ABOVE_SHADE, ABOVE_SHADE], [ABOVE_SHADE, BELOW_SHADES[0]], [BELOW_SHADES[1], BELOW_SHADES[0]]]);
    });
    it('DES-19: parts a ramp between two floors, each drawing its own share', () => {
        const { drawings, layers } = blockMap('x', 'x', floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 40, 10, 12), slab(40, 0, 60, 10, 0, 12)));
        const cutAt = 40 + (20 * (layers[0]?.yRange?.[1] ?? NaN)) / 12;
        /* how far east each floor's own ground reaches, and where it starts on the ramp */
        const own = drawings.map(({ drawing }, i) => {
            const [s, , tx] = layers[i]?.affine ?? [1, 0, 0];
            const paths = drawing.layers.filter(l => FLOOR_SHADES.some(shade => shade === l.fill)).flatMap(l => l.paths);
            return paths.flatMap(p => [...p.matchAll(/[ML]([\d.]+),/g)].map(m => (Number(m[1]) - tx) / s)).filter(x => x > 41);
        });
        expect(layers).toHaveLength(2);
        expect(Math.max(...(own[0] ?? []))).toBeCloseTo(cutAt, 1);
        expect(Math.min(...(own[1] ?? []))).toBeCloseTo(cutAt, 1);
        expect(Math.max(...(own[1] ?? []))).toBeCloseTo(60, 1);
    });
    it('has a line for each open side', () => {
        const lines = blockMap('x', 'x', floorOf(slab(0, 0, 10, 10, 0))).drawings[0]?.drawing.layers.filter(l => l.walls).flatMap(l => l.paths).join('');
        expect(lines?.match(/M/g)).toHaveLength(4);
    });
    it('is lighter where it is higher', () => {
        const ramp = blockMap('x', 'x', floorOf(slab(0, 0, 10, 10, 0), slab(20, 0, 30, 10, 10)));
        const layers = ramp.drawings[0]?.drawing.layers.filter(l => l.fill) ?? [];
        expect(layers.map(l => l.fill)).toEqual([FLOOR_SHADES[0], FLOOR_SHADES[FLOOR_SHADES.length - 1]]);
        /* the lower slab is the one on the left */
        const left = (path: string | undefined) => Number(/^M([\d.]+),/.exec(path ?? '')?.[1]);
        expect(left(layers[0]?.paths[0])).toBeLessThan(left(layers[1]?.paths[0]));
    });
    it('greys go one way: below, the floor, above', () => {
        const light = (hex: string) => parseInt(hex.slice(1, 3), 16);
        const all = [...[...BELOW_SHADES].reverse(), ...FLOOR_SHADES, ABOVE_SHADE].map(light);
        expect(all).toEqual([...all].sort((a, b) => a - b));
        expect(new Set(all).size).toBe(all.length);
    });
    it('edges this floor brightly and the others quietly', () => {
        const strokes = (map().drawings[1]?.drawing.layers ?? []).map(l => l.stroke);
        expect(strokes).toContain(FLOOR_EDGE);
        expect(strokes).toContain(OTHER_EDGE);
    });
    it('is what the core takes', () => {
        const { drawings, layers } = map();
        for (const { id, drawing } of drawings) expect(isValidAssetOutput({ kind: 'floorplan', id, drawing })).toBe(true);
        for (const l of layers) expect(MapLayerSchema.safeParse(l).success).toBe(true);
        expect(layers.map(l => l.svg)).toEqual(drawings.map(d => `maps/${d.id}.svg`));
        const [first] = drawings;
        if (!first) throw new Error('no drawing');
        expect(floorplanToSvg({ ...first.drawing, heights: undefined })).toContain('<path');
    });
});

describe('DES-29: the ground handed over with its heights', () => {
    /* a floor's triangles, each corner [x, z, height] back in the block's units */
    const handedOver = (i: number, { drawings, layers } = map()) => {
        const [heights, affine] = [drawings[i]?.drawing.heights, layers[i]?.affine];
        if (!heights || !affine) throw new Error(`no heights for floor ${i}`);
        const [sx, , tx, , sy, ty] = affine;
        const { triangles, walls } = decodeHeights(heights.data);
        const corners = Array.from({ length: triangles.length / 3 }, (_, k) => {
            const [u = NaN, v = NaN, y = NaN] = triangles.subarray(k * 3, k * 3 + 3);
            return [(u - tx) / sx, (v - ty) / sy, y].map(n => Math.round(n * 100) / 100).join();
        });
        return { corners: [...new Set(corners)].sort(), triangles: corners.length / 3, reach: heights.reach, walls: wallsOf(walls, affine) };
    };
    /* each wall's ends and heights, back in the block's units */
    const wallsOf = (walls: Float32Array, [sx, , tx, , sy, ty]: MapLayer['affine']) =>
        Array.from({ length: walls.length / 6 }, (_, k) => {
            const [u1 = NaN, v1 = NaN, u2 = NaN, v2 = NaN, low = NaN, high = NaN] = walls.subarray(k * 6, k * 6 + 6);
            const ends = [[(u1 - tx) / sx, (v1 - ty) / sy], [(u2 - tx) / sx, (v2 - ty) / sy]].map(p => p.map(n => Math.round(n * 100) / 100).join());
            return [...ends.sort(), low, high].join(' ');
        }).sort();
    const cornersOf = (x0: number, z0: number, x1: number, z1: number, y: number) => [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => `${x},${z},${y}`);
    const HALL_CORNERS = cornersOf(0, 0, 40, 40, 0);

    it('holds a floor’s own ground where the map draws it', () =>
        expect(handedOver(0)).toMatchObject({ corners: HALL_CORNERS.sort(), triangles: 2, reach: 30 }));
    it('DES-35: holds where that ground ends, as lines at its height, and not the ends of the ground above', () => {
        expect(handedOver(0).walls).toEqual(['0,0 0,40 0 0', '0,0 40,0 0 0', '0,40 40,40 0 0', '40,0 40,40 0 0']);
        expect(handedOver(1).walls.filter(w => w.endsWith(' 0 0'))).toEqual(handedOver(0).walls);
        expect(handedOver(1).walls.filter(w => w.endsWith(' 12 12'))).toHaveLength(8);
    });
    it('DES-35: has a slope’s side from its lowest to its highest, and no line where ground goes on', () => {
        const ramp = blockMap('x', 'x', floorOf(slab(0, 0, 10, 10, 0), slab(10, 0, 20, 10, 0, 3)));
        expect(handedOver(0, ramp).walls).toEqual(['0,0 0,10 0 0', '0,0 10,0 0 0', '0,10 10,10 0 0', '10,0 20,0 0 3', '10,10 20,10 0 3', '20,0 20,10 3 3']);
    });
    it('holds the floors below too, and never the ground above', () => {
        expect(handedOver(1).triangles).toBe(6);
        expect(handedOver(1).corners).toEqual([...HALL_CORNERS, ...cornersOf(0, 30, 40, 36, 12), ...cornersOf(50, 0, 60, 10, 12)].sort());
        expect(handedOver(0).corners.some(c => c.endsWith(',12'))).toBe(false);
    });
    it('cuts a ramp between two floors where the upper one starts', () => {
        const ramp = blockMap('x', 'x', floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 40, 10, 12), slab(40, 0, 60, 10, 0, 12)));
        const cut = ramp.layers[0]?.yRange?.[1];
        const top = (i: number) => Math.max(...handedOver(i, ramp).corners.map(c => Number(c.split(',')[2])));
        expect([top(0), top(1)]).toEqual([cut, 12]);
    });
    it('leaves only outlines, under what the app shades instead: the ground above, then this and the floors below', () => {
        for (const [i, strokes] of [[0, [[FLOOR_EDGE, 0.8, ABOVE_EDGE_OPACITY], [SHADED_EDGE, 2, undefined]]], [1, [[FLOOR_EDGE, 2, BELOW_EDGE_OPACITY], [SHADED_EDGE, 2, undefined]]]] as const) {
            const layers = map().drawings[i]?.drawing.layers ?? [];
            const kept = layers.filter(l => !l.ground && !l.walls);
            expect(kept.map(l => [l.stroke, l.strokeWidth, l.strokeOpacity])).toEqual(strokes);
            expect(kept.some(l => l.fill)).toBe(false);
            expect(layers.slice(0, kept.length)).toEqual(kept);
            expect(layers.length).toBeGreaterThan(kept.length);
        }
    });
    it('DES-54: every line of another floor is faint by its opacity, as today’s colour looked on the page, and this floor’s is not', () => {
        const over = (opacity: number) => [1, 3, 5].map(i => [FLOOR_EDGE, '#1a1b18'].map(c => parseInt(c.slice(i, i + 2), 16)).reduce((ink, page) => ink * opacity + page * (1 - opacity)));
        for (const [opacity, colour] of [[ABOVE_EDGE_OPACITY, OTHER_EDGE], [BELOW_EDGE_OPACITY, SHADED_EDGE]] as const)
            over(opacity).forEach((v, i) => expect(Math.abs(v - parseInt(colour.slice(1 + 2 * i, 3 + 2 * i), 16)), colour).toBeLessThan(14));
        const { drawings } = blockMap('x', 'x', floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 40, 10, 12), slab(0, 0, 40, 5, 24)));
        for (const { drawing } of drawings) {
            const lines = drawing.layers.filter(l => !l.ground && !l.walls);
            expect(lines.filter(l => l.strokeOpacity === undefined).map(l => l.paths.join('').match(/M/g)?.length)).toEqual([4]);
        }
    });
    it('outlines every floor above, every floor below, and its own', () => {
        const { drawings } = blockMap('x', 'x', floorOf(slab(0, 0, 40, 40, 0), slab(0, 0, 40, 10, 12), slab(0, 0, 40, 5, 24)));
        const sides = drawings.map(({ drawing }) => [ABOVE_EDGE_OPACITY, BELOW_EDGE_OPACITY, undefined].map(o => drawing.layers.filter(l => !l.ground && !l.walls && l.strokeOpacity === o).flatMap(l => l.paths).join('').match(/M/g)?.length ?? 0));
        expect(sides).toEqual([[8, 0, 4], [4, 4, 4], [0, 8, 4]]);
    });
});

describe('DES-36: walls, drops and what can’t be told, each its own lines', () => {
    const end = (kind: End['kind'], x0: number, x1: number, z = 0): End => ({ kind, side: [[x0, 5, z], [x1, 5, z], [0, 1]] });
    const flat = (scale: number, ...ends: End[]) => linesOf(scale, ends).map(line => line.map(([x, y, z]) => [x, y, z].map(v => Math.round(v * 100) / 100)));
    it('draws a wall as two lines, the second behind the first and never far', () => {
        expect(flat(10, end('wall', 0, 8))).toEqual([[[0, 5, 0], [8, 5, 0]], [[0, 5, WALL_THICK / 10], [8, 5, WALL_THICK / 10]]]);
        expect(flat(1, end('wall', 0, 8))[1]).toEqual([[0, 5, 0.45], [8, 5, 0.45]]);
    });
    it('draws a drop as a line with ticks off the ground, as far apart on the map whatever its scale', () => {
        for (const scale of [1, 4]) {
            const [edge, ...ticks] = flat(scale, end('drop', 0, 60));
            expect(edge).toEqual([[0, 5, 0], [60, 5, 0]]);
            expect(ticks).toHaveLength((60 * scale) / TICK_EVERY);
            for (const [foot, tip] of ticks) expect(tip).toEqual([foot?.[0], 5, Math.round((TICK_LONG / scale) * 100) / 100]);
        }
    });
    it('goes on with a drop’s ticks round its corners, and gives a short one a tick in its middle', () => {
        const pieces = Array.from({ length: 12 }, (_, i) => end('drop', i, i + 1));
        expect(linesOf(1, pieces)).toHaveLength(12 + 1);
        /* whichever way round each piece was given */
        const turned = pieces.map((e, i): End => (i % 2 ? { ...e, side: [e.side[1], e.side[0], e.side[2]] } : e));
        expect(linesOf(1, [...turned].reverse())).toHaveLength(12 + 1);
        expect(flat(1, end('drop', 0, 2))[1]).toEqual([[1, 5, 0], [1, 5, TICK_LONG]]);
    });
    it('draws what can’t be told, and a drop under a metre long, as a line alone', () => {
        expect(flat(1, end('unknown', 0, 8))).toEqual([[[0, 5, 0], [8, 5, 0]]]);
        expect(flat(1, end('drop', 0, 0.8))).toEqual([[[0, 5, 0], [0.8, 5, 0]]]);
    });
    it('knows the way off the ground, whichever way its triangle runs', () => {
        const mesh = slab(0, 0, 10, 10, 0);
        for (const triangles of [mesh.triangles, mesh.triangles.map(([a, b, c]) => [c, b, a] as const)]) {
            const sides = [...openSides(floorOf({ ...mesh, triangles })).values()].flat();
            expect(sides).toHaveLength(4);
            for (const [a, b, off] of sides) {
                const [x, z] = [(a[0] + b[0]) / 2 - 5, (a[2] + b[2]) / 2 - 5];
                expect(off[0] * x + off[1] * z).toBeCloseTo(5);
                expect(Math.hypot(...off)).toBeCloseTo(1);
            }
        }
    });
    it('gives a triangle seen edge-on no way off it, and no number that isn’t one', () => {
        const upright: FakeMesh = { vertices: [[0, 0, 0], [5, 0, 0], [10, 4, 0]], triangles: [[0, 1, 2]] };
        for (const [, , off] of [...openSides(floorOf(upright)).values()].flat()) expect(off).toEqual([0, 0]);
        expect([...openSides(floorOf(upright)).values()].flat().length).toBeGreaterThan(0);
    });
    it('hands the app the same lines for the shaded map and the flat one', () => {
        const kinds = (kind: End['kind']) => blockMap('x', 'x', floorOf(slab(0, 0, 40, 40, 0)), [], [], () => ({ sorted: sides => sides.map(side => ({ kind, side })), closed: [] }));
        const counts = (['unknown', 'wall', 'drop'] as const).map(kind => {
            const drawing = kinds(kind).drawings[0]?.drawing;
            if (!drawing?.heights) throw new Error('no heights');
            const flatLines = drawing.layers.filter(l => l.walls).flatMap(l => l.paths).join('').match(/M/g)?.length;
            expect(flatLines).toBe(decodeHeights(drawing.heights.data).walls.length / 6);
            return flatLines;
        });
        expect(counts[0]).toBe(4);
        expect(counts[1]).toBe(8);
        expect(counts[2]).toBeGreaterThan(8);
    });
});

describe('DES-21: the player on the map', () => {
    const layer = (): MapLayer => {
        const [l] = blockMap('x', 'x', floorOf(slab(-10, 100, 30, 120, 0))).layers;
        if (!l) throw new Error('no layer');
        return l;
    };
    it('has x to the right and z up the page, the block centred', () => {
        const [a, b] = [worldToMapPoint(layer(), at(-10, 0, 100)), worldToMapPoint(layer(), at(30, 0, 120))];
        expect(b.u).toBeGreaterThan(a.u);
        expect(b.v).toBeLessThan(a.v);
        expect((a.u + b.u) / 2).toBeCloseTo(VIEW_W / 2, 1);
        expect((a.v + b.v) / 2).toBeCloseTo(VIEW_H / 2, 1);
        /* one scale both ways */
        expect((b.u - a.u) / 40).toBeCloseTo((a.v - b.v) / 20, 4);
    });
    it('has three marks of its frame, each where the page has it', () =>
        expect((layer().landmarks ?? []).map(({ world: [x, y, z] }) => worldToMapPoint(layer(), at(x, y, z))).map(({ u, v }) => [Math.round(u), Math.round(v)])).toEqual([[250, 250], [750, 250], [500, 700]]));
    it('puts the player where the drawing has that ground', () => {
        const floor = floorOf(slab(-10, 100, 30, 120, 0));
        const f = frameOf(floor);
        const p = worldToMapPoint(layer(), at(-10, 0, 100));
        expect(outline(f, floor)).toContain(`${Math.round(p.u * 10) / 10},${Math.round(p.v * 10) / 10}`);
    });
    it('turns the arrow as a compass does', () =>
        expect([0, 90, 270].map(headingDeg => worldToMapPoint(layer(), { x: 0, y: 0, z: 0, headingDeg }).screenHeadingDeg)).toEqual([0, 90, 270]));
});

describe('the outline and the edges', () => {
    const F = { scale: 1, tx: 0, ty: 100 };
    const corners = (path: string) => path.split('M').slice(1).map(l => l.replace('Z', '').split('L').length);
    it('leaves out the side two triangles share', () => expect(corners(outline(F, floorOf(slab(0, 0, 10, 10, 0))))).toEqual([4]));
    it('keeps a hole as a way round of its own', () => {
/* three by three, the middle one missing */
        const cells = [0, 1, 2].flatMap(i => [0, 1, 2].flatMap(k => (i === 1 && k === 1 ? [] : [slab(i * 10, k * 10, i * 10 + 10, k * 10 + 10, 0)])));
        const ring = floorOf(...cells);
        expect(corners(outline(F, ring)).sort((a, b) => a - b)).toEqual([4, 12]);
    });
    it('is nothing for upright triangles', () => expect(outline(F, floorOf({ vertices: [[0, 0, 0], [1, 0, 0], [1, 9, 0]], triangles: [[0, 1, 2]] }))).toBe(''));

    const sides = (...m: FakeMesh[]) => [...openSides(floorOf(...m)).values()].flat();
    const open = (...m: FakeMesh[]) => sides(...m).length;
    it('finds a slab’s four sides', () => expect(open(slab(0, 0, 10, 10, 0))).toBe(4));
    it('draws no line where two pieces meet corner to corner', () =>
        expect(open(slab(0, 0, 10, 10, 0), slab(10, 0, 20, 10, 0))).toBe(6));
    it.each([
        ['in the middle', 19, 21],
        ['off the middle', 5, 7],
    ])('opens a room’s side only where a corridor meets it %s', (_, z0, z1) => {
        const lines = sides(slab(0, 0, 10, 40, 0), slab(10, z0, 20, z1, 0));
        const wall = lines.filter(([a, b]) => a[0] === 10 && b[0] === 10).map(([a, b]) => [a[2], b[2]].sort((p, q) => p - q));
        expect(wall.sort(([a = 0], [b = 0]) => a - b)).toEqual([[0, z0], [z1, 40]]);
    });
    it('draws one at a drop beside a ramp that rises to its height further on', () =>
        expect(sides(slab(0, 0, 10, 10, 5), slab(10, 0, 50, 10, 0, 30)).some(([a, b]) => a[0] === 10 && b[0] === 10 && a[1] === 5)).toBe(true));
    it('draws none at a step between pieces', () => expect(open(slab(0, 0, 10, 10, 0), slab(10, 0, 20, 10, 0.5))).toBe(6));
    it('draws one at a drop between pieces', () => expect(open(slab(0, 0, 10, 10, 0), slab(10, 0, 20, 10, 5))).toBe(8));
});

describe('DES-32: the pins of the ways through', () => {
    const built = (ladders: Parameters<typeof blockMap>[4]) =>
        blockMap('test-place', 'Test Place', floorOf(HALL, WALK, TOWER), [], ladders).layers.map(l => l.landmarks.filter(p => p.kind !== 'calibration'));
    it('a ladder between levels has a pin at each end, each saying which way it goes', () =>
        expect(built([{ id: 'way-r1', top: [20, 12, 33], bottom: [20, 0, 33] }])).toEqual([
            [{ id: 'way-r1-bottom', label: 'Ladder Up', kind: 'poi', category: 'climbs', world: [20, 0, 33] }],
            [{ id: 'way-r1-top', label: 'Ladder Down', kind: 'poi', category: 'climbs', world: [20, 12, 33] }],
        ]));
    it('one within a level has one pin, where it starts up', () =>
        expect(built([{ id: 'way-r1', top: [20, 3, 33], bottom: [20, 0, 33] }])).toEqual([
            [{ id: 'way-r1', label: 'Ladder', kind: 'poi', category: 'climbs', world: [20, 0, 33] }],
            [],
        ]));
    it('has both its ends inside the drawing', () => {
        const { layers } = blockMap('test-place', 'Test Place', floorOf(HALL, WALK, TOWER), [], [{ id: 'l', top: [150, 12, 20], bottom: [-90, 0, 20] }]);
        const us = layers.flatMap(l => l.landmarks.filter(p => p.category === 'climbs').map(({ world: [x, y, z] }) => worldToMapPoint(l, at(x, y, z)).u));
        expect(us).toHaveLength(2);
        for (const u of us) expect(Math.abs(u - VIEW_W / 2)).toBeLessThan(VIEW_W / 2 - 50);
    });
    it('DES-33: one the game keeps no flag for says nothing of its state', () => {
        const way = { id: 'w', kind: 'doors', label: 'Door' } as const;
        expect(wayPin(way, [1, 0, 1])).toEqual({ id: 'w', kind: 'poi', label: 'Door', category: 'doors', world: [1, 0, 1] });
        expect(wayPin({ ...way, opened: { flag: 'x' } }, [1, 0, 1]).collectedBy).toEqual({ flag: 'x' });
    });
});

describe('DES-23: the treasure pins', () => {
    const taken = { flag: 'taken' };
    const pinned = (...positions: Array<readonly [number, number, number]>) =>
        blockMap('test-place', 'Test Place', floorOf(HALL, WALK, TOWER), positions.map((at, i) => treasurePin(10_300 + i, at, taken))).layers.map(l =>
            l.landmarks.filter(p => p.kind !== 'calibration'),
        );
    it('are on the floor they lie on alone, where they lie, and say only that they are a treasure', () => {
        const pin = { label: 'Treasure', kind: 'poi', category: 'treasures', collectedBy: taken };
        expect(pinned([10, 0.4, 20], [20, 12.3, 33])).toEqual([
            [{ ...pin, id: 'treasure-10300', world: [10, 0.4, 20] }],
            [{ ...pin, id: 'treasure-10301', world: [20, 12.3, 33] }],
        ]);
    });
    it('are on the floor the app puts a player there on', () => {
        const { layers } = blockMap('test-place', 'Test Place', floorOf(HALL, WALK, TOWER), [0.4, 5.9, 6.1, 12].map((y, id) => treasurePin(id, [10, y, 33], taken)));
        const placed = layers.flatMap(l => l.landmarks.filter(p => p.kind !== 'calibration').map(p => ({ floor: l.id, y: p.world[1] })));
        expect(placed).toHaveLength(4);
        for (const { floor, y } of placed) expect(selectMapLayer({ viewBox: [VIEW_W, VIEW_H], hysteresisMs: 0, layers }, at(10, y, 33), null, 0).layerId).toBe(floor);
    });
    /* the ground here is 0 to 60 across, 0 to 40 up the page and 0 to 12 high */
    const EDGES = [[-49, 0, 20], [109, 0, 20], [20, 0, -49], [20, 0, 89], [20, -4, 20], [20, 61, 20]] as const;
    it('are on one floor alone at the very height between two', () => {
        const cut = map().layers[0]?.yRange?.[1] ?? NaN;
        const { layers } = blockMap('test-place', 'Test Place', floorOf(HALL, WALK, TOWER), [treasurePin(1, [10, cut, 33], taken)]);
        expect(layers.map(l => l.landmarks.filter(p => p.category === 'treasures').length)).toEqual([0, 1]);
    });
    it.each(EDGES)('hold one just past the ground, inside the drawing: %d, %d, %d', (x, y, z) => {
        const { layers } = blockMap('test-place', 'Test Place', floorOf(HALL, WALK, TOWER), [treasurePin(1, [x, y, z], taken)]);
        const [found, ...more] = layers.flatMap(layer => layer.landmarks.filter(p => p.category === 'treasures').map(() => worldToMapPoint(layer, at(x, y, z))));
        expect(more).toEqual([]);
        expect(found?.u).toBeGreaterThan(50);
        expect(found?.u).toBeLessThan(VIEW_W - 50);
        expect(found?.v).toBeGreaterThan(50);
        expect(found?.v).toBeLessThan(VIEW_H - 50);
    });
});
