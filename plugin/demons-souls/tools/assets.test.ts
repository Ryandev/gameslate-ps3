import fs from 'node:fs';
import path from 'node:path';
import { decodeHeights, goalPinProblems, isValidAssetOutput, knownGoalPins, worldToMapPoint, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { fakeBlock, fakeBnd, fakeMsb, fakeNvm, fakeWays, inputFile, MSB_SECTIONS, slab, upright, WAY_AT, type FakeMesh, type FakePart } from '../fixtures/fake-disc.js';
import { board, fakeFlver, fakeTpf, flat } from '../fixtures/fake-chr.js';
import { DES_BLOCKS, type DesBlock } from '../places.js';
import { blockFile, desExtractor, drawnFloor } from './assets.js';
import { PART_DEMON } from '../archstones.js';
import { NEXUS, NEXUS_STONES } from '../nexus.js';
import { CHAINS, nameOf, PERSON_PLACES, REVIVER, stepGoal, wayPinId } from '../step-places.js';
import { isTreasureFlag } from '../treasures.js';
import { missions } from '../quests.js';
import { walkthrough } from '../walkthrough.js';
import { FALSE_WALLS, PART_WAYS } from '../ways.js';
import { readCollision } from './collision.js';
import { PART_NAVMESH, readFloor, readMsb, readTreasures, type Triangle, type Vec3 } from './files.js';
import { bounds, cutFloors, groundAt } from './floors.js';
import { archivesOf } from './level-textures.js';
import { openSides, VIEW_H, VIEW_W } from './maps.js';

const FLOOR = slab(0, 0, 20, 20, 0);
const ONLY_OUTLINES = 'no level models (.flver) and textures (.tpf) here, so the maps are only outlines';
const disc = (): InputFile[] => DES_BLOCKS.flatMap(b => fakeBlock(blockFile(b.area), [FLOOR]));
const locationOf = (outputs: readonly AssetOutput[]) => outputs.flatMap(o => (o.kind === 'location' ? [o] : []));

/* a block of one mesh and things to take on it, 5 m into it, one parked on a dummy and one no one can take */
const withTreasure = (block: DesBlock, id: number) =>
    fakeBlock(blockFile(block.area), [FLOOR], [
        { model: 'n0' }, { model: 'body', type: 1, position: [5, 0, 5], id }, { model: 'body', type: 9, position: [900, 0, 900], id: 10_999 }, { model: 'body', type: 1, position: [6, 0, 6], id: 1_600 },
    ], [{ part: 1 }, { part: 2 }, { part: 3 }]);
const treasuresOf = (outputs: readonly AssetOutput[]) =>
    locationOf(outputs).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks.filter(p => p.category === 'treasures')));

describe('DES-23: the treasures on each map', () => {
    it.each(DES_BLOCKS)('$id has its own, taken by its own world’s flags', block => {
        const outputs = desExtractor().buildAsset(`map.${block.id}`, withTreasure(block, 10_250));
        expect(outputs.every(isValidAssetOutput)).toBe(true);
        expect(treasuresOf(outputs)).toMatchObject([{ label: 'Treasure', world: [5, 0, 5], collectedBy: { bit: { set: `treasures-${block.area >>> 24}`, index: 1, mask: 4 } } }]);
    });
});

describe('DES-25: the archstones on each map', () => {
    const stones = (outputs: readonly AssetOutput[]) =>
        locationOf(outputs).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks.filter(p => p.category === 'archstones')));
    const built = (block: DesBlock) =>
        stones(desExtractor().buildAsset(`map.${block.id}`, fakeBlock(blockFile(block.area), [FLOOR], [
            { model: 'n0' }, { model: 'o0301', type: 1, position: [2, 0, 2] }, { model: 'o0300', type: 1, position: [5, 0, 5], id: 1_975 + ((block.area >>> 16) & 0xff) }, { model: 'o0300', type: 1, position: [7, 0, 7], id: 1_140 }, { model: 'o0300', type: 9, position: [6, 0, 6] }, { model: 'o0400', type: 1, position: [5, 0, 5] },
        ])));
    const unnamed = ['tutorial-1', 'tutorial-2', 'tutorial-3', 'boletarian-palace-4'];
    it.each(DES_BLOCKS.filter(b => b.area !== NEXUS && !unnamed.includes(b.id)))('$id: where the player arrives, and where its demon fell once it has', block => {
        const boss = PART_DEMON.get(block.area);
        expect(built(block)).toMatchObject([
            { id: `archstone-arrival-${block.area.toString(16)}`, label: 'Archstone', world: [2, 0, 2] },
            { id: `archstone-left-${block.area.toString(16)}`, label: 'Archstone', world: [5, 0, 5], hiddenWhen: { not: { flag: `beaten-${boss}` } } },
        ]);
        expect(built(block)[0]).not.toHaveProperty('hiddenWhen');
    });
    it.each(DES_BLOCKS.filter(b => unnamed.includes(b.id)))('$id: none', block => expect(built(block)).toEqual([]));
});

const WAY_CATEGORIES = ['doors', 'fog-gates', 'levers', 'climbs'];
const waysOf = (outputs: readonly AssetOutput[]) =>
    locationOf(outputs).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks.filter(p => WAY_CATEGORIES.includes(p.category ?? ''))));

describe('DES-66: the archstones of the Nexus', () => {
    const nexus = blockFile(NEXUS);
    const { parts, regions } = fakeWays(nexus);
    /* each somewhere of its own, and the sixth, which leads to no world */
    const placed = [...parts, { model: 'o1050', type: 1, id: 1005 }].map((p, i): FakePart => (p.type === 1 ? { ...p, position: [2 + i, 0, 3] } : p));
    const build = (p: readonly FakePart[]) => desExtractor().buildAsset('map.the-nexus', [inputFile(`mapstudio/${nexus}.msb`, fakeMsb([{ model: 'n0' }, ...p], MSB_SECTIONS, [], regions)), inputFile(`${nexus}/${nexus}.nvmbnd`, fakeBnd([['n0.nvm', fakeNvm(FLOOR)]]))]);
    const stonesOf = (outputs: readonly AssetOutput[]) => locationOf(outputs).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks.filter(p => p.category === 'archstones')));

    it('pins each where its own object stands, leaves out the one of no world, and opens the world’s first part from it', () => {
        const pins = stonesOf(build(placed));
        const at = (object: number) => placed.find(p => p.id === object)?.position?.[0];
        expect(pins.map(p => [p.label, p.world[0], p.opensPlace, p.standsFor?.length])).toEqual([
            ['Archstone to Boletarian Palace', at(1000), 'boletarian-palace-1', 3],
            ['Archstone to Shrine of Storms', at(1001), 'shrine-of-storms-1', 2],
            ['Archstone to Tower of Latria', at(1002), 'tower-of-latria-1', 2],
            ['Archstone to Valley of Defilement', at(1003), 'valley-of-defilement-1', 2],
            ['Archstone to Stonefang Tunnel', at(1004), 'stonefang-tunnel-1', 2],
        ]);
    });
    it('shows a stone up the stairs from the hall too, over the same spot, and ringed as the stone is', () => {
        const pins = stonesOf(build(placed.map((p): FakePart => (p.id === 1002 && p.position ? { ...p, position: [p.position[0], 6.8, p.position[2]] } : p))));
        const [stone, below, ...more] = pins.filter(p => p.opensPlace === 'tower-of-latria-1');
        if (!stone || !below) throw new Error('not twice');
        expect(more).toEqual([]);
        expect(below).toEqual({ ...stone, id: `${stone.id}-below`, label: 'Archstone to Tower of Latria, up the stairs', world: [stone.world[0], 0, stone.world[2]] });
        expect(pins).toHaveLength(6);
    });
    it('is refused where the disc lacks one', () => expect(() => build(placed.filter(p => p.id !== 1002))).toThrow(/archstone 1002 is placed 0 times/));
});

describe('DES-32: the ways on each map', () => {
    it.each(DES_BLOCKS)('$id has each of its own, where the disc places it', block => {
        const pins = waysOf(desExtractor().buildAsset(`map.${block.id}`, fakeBlock(blockFile(block.area), [FLOOR])));
        const { ways, ladders } = PART_WAYS.get(block.area) ?? { ways: [], ladders: [] };
        /* a ladder here starts and ends on the one level */
        expect(pins.map(p => p.label)).toEqual([...ways.map(w => w.label), ...ladders.map(() => 'Ladder')]);
        for (const p of pins) expect(p.world).toEqual(WAY_AT);
        expect(new Set(pins.map(p => p.id)).size).toBe(pins.length);
        for (const p of pins) expect(p.id).toContain(block.area.toString(16));
        /* DES-33: a state only where the table has one */
        expect(pins.map(p => p.collectedBy !== undefined)).toEqual([...ways.map(w => w.opened !== undefined), ...ladders.map(() => false)]);
        /* one the game puts there later is off the map until then */
        expect(pins.map(p => p.hiddenWhen !== undefined)).toEqual([...ways.map(w => w.placedBy !== undefined), ...ladders.map(() => false)]);
    });
    it('is refused where the disc lacks one, or has it twice', () => {
        const block = DES_BLOCKS.find(b => b.area === 0x02000000);
        if (!block) throw new Error('no block');
        const name = blockFile(block.area);
        const { parts, regions } = fakeWays(name);
        const build = (p: typeof parts, r: typeof regions) =>
            desExtractor().buildAsset(`map.${block.id}`, [
                inputFile(`mapstudio/${name}.msb`, fakeMsb([{ model: 'n0' }, ...p], MSB_SECTIONS, [], r)),
                inputFile(`${name}/${name}.nvmbnd`, fakeBnd([['n0.nvm', fakeNvm(FLOOR)]])),
            ]);
        expect(() => build(parts, regions)).not.toThrow();
        expect(() => build(parts.slice(1), regions)).toThrow(/object 1000 is placed 0 times/);
        expect(() => build([...parts, ...parts.slice(0, 1)], regions)).toThrow(/object 1000 is placed 2 times/);
        expect(() => build(parts, regions.slice(1))).toThrow(/region 2026 is placed 0 times/);
    });
});

describe('DES-60: the people of Missions on each map', () => {
    const peopleOf = (outputs: readonly AssetOutput[]) => locationOf(outputs).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks.filter(p => p.category === 'people')));
    it.each(DES_BLOCKS)('$id has its own, where the disc places them', block => {
        const outputs = desExtractor().buildAsset(`map.${block.id}`, fakeBlock(blockFile(block.area), [FLOOR]));
        expect(outputs.every(isValidAssetOutput)).toBe(true);
        const places = PERSON_PLACES.filter(p => p.area === block.area);
        expect(peopleOf(outputs)).toEqual(
            places.map(p => ({
                id: p.pinId,
                kind: 'npc',
                label: nameOf(p),
                category: 'people',
                world: WAY_AT,
                ...(p.goal ? { goal: { locationId: block.id, pinId: p.pinId } } : {}),
                ...(p.revealWhen ? { revealWhen: p.revealWhen } : {}),
                ...(p.hiddenWhen ? { hiddenWhen: p.hiddenWhen } : {}),
            })),
        );
    });
    it('DES-67: marks the top of Latria’s tower only as a step’s goal', () => {
        const pinsOf = (id: string, area: number) => locationOf(desExtractor().buildAsset(`map.${id}`, fakeBlock(blockFile(area), [FLOOR]))).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks));
        for (const b of DES_BLOCKS) {
            const found = pinsOf(b.id, b.area).filter(p => p.id === REVIVER.pinId);
            expect(found, b.id).toEqual(b.area === REVIVER.area ? [{ id: REVIVER.pinId, kind: 'poi', label: 'Top of the east tower', world: WAY_AT, goal: stepGoal(REVIVER.pinId).goal }] : []);
        }
    });
    it('DES-69: marks each chain’s tower only as a step’s goal', () => {
        const pins = locationOf(desExtractor().buildAsset('map.tower-of-latria-2', fakeBlock(blockFile(CHAINS.first.area), [FLOOR]))).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks));
        for (const { pinId, label } of Object.values(CHAINS)) expect(pins.filter(p => p.id === pinId)).toEqual([{ id: pinId, kind: 'poi', label, world: WAY_AT, goal: { locationId: 'tower-of-latria-2', pinId } }]);
    });
    it('is refused where the disc lacks one, or has two', () => {
        const name = blockFile(0x01000000);
        const { parts, regions } = fakeWays(name);
        const build = (p: typeof parts) => desExtractor().buildAsset('map.the-nexus', [inputFile(`mapstudio/${name}.msb`, fakeMsb([{ model: 'n0' }, ...p], MSB_SECTIONS, [], regions)), inputFile(`${name}/${name}.nvmbnd`, fakeBnd([['n0.nvm', fakeNvm(FLOOR)]]))]);
        expect(() => build(parts)).not.toThrow();
        /* a thing, or a dummy, with the same number is nobody */
        expect(() => build([...parts, { model: 'o1', type: 1, id: 613 }, { model: 'c1', type: 9, id: 615 }])).not.toThrow();
        expect(() => build(parts.filter(p => p.id !== 613))).toThrow(/character 613 is placed 0 times/);
        expect(() => build([...parts, ...parts.filter(p => p.id === 613)])).toThrow(/character 613 is placed 2 times/);
    });
});

describe('DES-58: the place each step leads to', () => {
    it('is a pin on that part’s map, and marked as the step’s own', () => {
        const pins = new Map(DES_BLOCKS.map(b => [b.id, locationOf(desExtractor().buildAsset(`map.${b.id}`, fakeBlock(blockFile(b.area), [FLOOR]))).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks))]));
        const known = knownGoalPins(walkthrough);
        for (const [id, on] of pins) expect(goalPinProblems(on, known), id).toEqual([]);
        for (const { id, pinId, locationId = '' } of walkthrough.chapters.flatMap(c => c.steps)) expect(pins.get(locationId)?.filter(p => p.id === pinId).map(p => p.goal?.pinId), id).toEqual([pinId]);
        for (const m of missions) for (const { pinId, locationId } of m.pins ?? []) expect(pins.get(locationId)?.some(p => p.id === pinId), m.id).toBe(true);
    });
});

describe('DES-36: a map whose collision can’t be had', () => {
    const [block] = DES_BLOCKS;
    if (!block) throw new Error('no block');
    const name = blockFile(block.area);
    const HKX = `${name}/${name}.hkxfilebnd`;
    const whole = fakeBlock(name, [FLOOR], undefined, undefined, [FLOOR, upright(20.5, 0, 20.5, 20, 0, 3)]);
    const lines = (inputs: readonly InputFile[]) =>
        desExtractor().buildAsset(`map.${block.id}`, inputs).flatMap(o => (o.kind === 'floorplan' && o.drawing.heights ? [decodeHeights(o.drawing.heights.data).walls.length / 6] : []));
    const notes = (inputs: readonly InputFile[]) => desExtractor().listAssets(inputs, 'folder').notes.filter(n => n.includes('.hkxfilebnd'));
    const without = whole.filter(f => f.name !== HKX);
    const broken = [...without, inputFile(HKX, new Uint8Array(400).fill(7))];
    it('is drawn with its walls where the file is there', () => {
        expect(lines(whole)).toEqual([5]);
        expect(notes(whole)).toEqual([]);
    });
    it('is still drawn, its edges plain lines, where the file is missing or no collision', () => {
        for (const inputs of [without, broken]) expect(lines(inputs)).toEqual([4]);
    });
    it('says so, once for a folder that has none', () => {
        const others = disc().filter(f => !f.name.includes(name));
        const map = "so its map doesn't tell walls from drops";
        expect(notes([...without, ...others])).toEqual([`${block.name}: its collision file (.hkxfilebnd) is missing, ${map}`]);
        expect(notes([...broken, ...others])).toEqual([`${block.name}: its collision file (.hkxfilebnd) can't be read, ${map}`]);
        expect(notes(disc().filter(f => !f.name.endsWith('.hkxfilebnd')))).toEqual(["no collision files (.hkxfilebnd) here, so the maps don't tell walls from drops"]);
    });
});

describe('DES-37: the walls that aren’t there', () => {
    /* a lane three wide, walled on both sides, whose floor goes on through the wall that isn't there */
    const LANE = slab(0, 0, 20, 3, 0);
    const solids = [LANE, upright(0, -0.4, 20, -0.4, 0, 3), upright(0, 3.4, 20, 3.4, 0, 3)];
    const built = (block: DesBlock, id: number) =>
        desExtractor().buildAsset(`map.${block.id}`, fakeBlock(blockFile(block.area), [LANE], [{ model: 'n0' }, { model: 'wall', type: 1, id, position: [10, 0, 1.5] }], undefined, solids));
    /* the lines that lie across the lane at the object, on the shaded map; its own ends are at 0 and 20 */
    const across = (outputs: readonly AssetOutput[]): number => {
        const [sx, , tx] = locationOf(outputs)[0]?.location.map?.layers[0]?.affine ?? [];
        return outputs.flatMap(o => {
            if (o.kind !== 'floorplan' || !o.drawing.heights) return [];
            const { walls } = decodeHeights(o.drawing.heights.data);
            return Array.from({ length: walls.length / 6 }, (_, i) => [walls[i * 6], walls[i * 6 + 2]].map(u => ((u ?? NaN) - (tx ?? NaN)) / (sx ?? NaN)));
        }).filter(xs => xs.every(x => x > 9 && x < 11)).length;
    };
    const known = [...FALSE_WALLS].flatMap(([area, ids]) => ids.map(id => ({ area, id })));
    it.each(known)('object $id is drawn as a wall across its passage, with no pin', ({ area, id }) => {
        const block = DES_BLOCKS.find(b => b.area === area);
        if (!block) throw new Error('no block');
        const outputs = built(block, id);
        expect(across(outputs)).toBe(2);
        const pins = locationOf(outputs).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks));
        expect(pins.filter(p => p.world[0] === 10 && !p.id.startsWith('ref_'))).toEqual([]);
        expect(JSON.stringify(outputs)).not.toMatch(/false wall|hidden(?!When)|illus|secret/i);
        /* any other object there is none */
        expect(across(built(block, 999))).toBe(0);
    });
});

describe('DES-18: maps built from the player’s disc', () => {
    it('names a block’s files by its area word', () => expect(blockFile(0x02010000)).toBe('m02_01_00_00'));
    it('lists a map a block, each saying its place', () => {
        const { assets, notes } = desExtractor().listAssets(disc(), 'folder');
        expect(notes).toEqual([ONLY_OUTLINES]);
        expect(assets.map(a => a.locations)).toEqual(DES_BLOCKS.map(b => [b.id]));
        expect(assets).toHaveLength(20);
    });
    it('builds each: its floors, and the location that names them', () => {
        const extractor = desExtractor();
        const inputs = disc();
        for (const { id, locations } of extractor.listAssets(inputs, 'folder').assets) {
            const outputs = extractor.buildAsset(id, inputs);
            expect(outputs.every(isValidAssetOutput)).toBe(true);
            const [location] = locationOf(outputs);
            expect([location?.id]).toEqual(locations);
            const drawn = outputs.flatMap(o => (o.kind === 'floorplan' ? [[o.drawing.width, o.drawing.height]] : []));
            expect(new Set(drawn.map(String))).toEqual(new Set([String(location?.location.map?.viewBox)]));
            expect(location?.location.map?.layers.map(l => l.id)).toEqual(outputs.flatMap(o => (o.kind === 'floorplan' ? [o.id] : [])));
        }
    });
    it('gives a world of several blocks its levels', () => {
        const [location] = locationOf(desExtractor().buildAsset('map.boletarian-palace-2', disc()));
        expect(location?.location).toMatchObject({ name: 'Boletarian Palace, part 2', levels: ['Boletarian Palace', 'Part 2'] });
    });
    it('takes file names in capitals', () => {
        const inputs = fakeBlock('m01_00_00_00', [FLOOR]).map(f => ({ ...f, name: f.name.toUpperCase() }));
        expect(desExtractor().listAssets(inputs, 'folder').assets.map(a => a.id)).toEqual(['map.the-nexus']);
    });
    it('says which blocks a folder lacks, one file or both', () => {
        const inputs = disc().filter(f => f.name !== 'm02_01_00_00/m02_01_00_00.nvmbnd');
        const { assets, notes } = desExtractor().listAssets(inputs, 'folder');
        expect(assets).toHaveLength(19);
        expect(notes).toEqual(['Boletarian Palace, part 2: its files are missing, so no map', ONLY_OUTLINES]);
        expect(() => desExtractor().buildAsset('map.boletarian-palace-2', inputs)).toThrow(/no m02_01_00_00/);
    });
    it('DES-50: lists a picture a block whose models and textures are there, after every map, and says which lack them', () => {
        const model = fakeFlver([{ name: 'root' }], [board('stone')]);
        const some = [...disc(), inputFile('m01_00_00_00/m1.flver', model), inputFile('m01/m01_0000.tpf', fakeTpf([{ name: 'stone', width: 4, height: 4, data: flat(0xffff) }])), inputFile('m02_00_00_00/m1.flver', model)];
        const { assets, notes } = desExtractor().listAssets(some, 'folder');
        expect(assets.map(a => a.id)).toEqual([...DES_BLOCKS.map(b => `map.${b.id}`), 'painted.the-nexus']);
        expect(assets.at(-1)?.locations).toEqual(['the-nexus']);
        expect(notes).toHaveLength(20);
        /* and what of a picture's own is missing: the world's other archives, whose ground would be blank with no word of it */
        expect(notes).toContain('The Nexus: m01_0001.tpf and 12 more of its models and textures are missing, so parts of its painted map are blank');
        expect(notes).toContain('Boletarian Palace, part 1: its models (.flver) or textures (.tpf) are missing, so its map is only an outline');
        const picture = desExtractor().buildAsset('painted.the-nexus', some);
        expect(picture.every(isValidAssetOutput)).toBe(true);
        const layers = locationOf(desExtractor().buildAsset('map.the-nexus', some)).flatMap(o => o.location.map?.layers ?? []);
        expect(picture.map(o => o.id)).toEqual(layers.map(l => l.id));
    });
    it('DES-50: says nothing of a picture that has all it is made of, and names a model placed but not there', () => {
        const archives = archivesOf(1).map(name => inputFile(`m01/${name}`, fakeTpf([{ name: 'stone', width: 4, height: 4, data: flat(0xffff) }])));
        const model = inputFile('m01_00_00_00/m1.flver', fakeFlver([{ name: 'root' }], [board('stone')]));
        const notesOf = (...models: string[]) =>
            desExtractor().listAssets([...fakeBlock('m01_00_00_00', [FLOOR], [{ model: 'n0' }, ...models.map(m => ({ model: m, type: 0 }))]), model, ...archives], 'folder').notes.filter(n => /painted/.test(n));
        expect(notesOf('m1')).toEqual([]);
        expect(notesOf('m1', 'm2')).toEqual(['The Nexus: m2.flver is missing, so parts of its painted map are blank']);
        /* a map file that can't be read stops no other's being listed */
        const broken = [...fakeBlock('m01_00_00_00', [FLOOR]).map(f => (f.name.endsWith('.msb') ? inputFile(f.name, new Uint8Array(8)) : f)), model, ...archives];
        expect(desExtractor().listAssets(broken, 'folder').assets.map(a => a.id)).toContain('painted.the-nexus');
    });
    /* a level's one flat square, in one grey */
    const pieceOf = (folder: string, [x0, z0, x1, z1]: readonly [number, number, number, number]): InputFile[] => {
        const corners = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x = 0, z = 0]) => ({ at: [x, 0, z] as const, normal: [0, 1, 0] as const }));
        return [
            inputFile(`${folder}/m1.flver`, fakeFlver([{ name: 'root' }], [{ ...board('stone'), vertices: corners }])),
            inputFile(`${folder.slice(0, 3)}/${folder.slice(0, 3)}_0000.tpf`, fakeTpf([{ name: 'stone', width: 4, height: 4, data: flat(0xffff) }])),
        ];
    };
    /* how light the picture is at a place in the world, by the outline's own layer */
    const lightAt = (block: DesBlock, inputs: readonly InputFile[]) => {
        const [layer] = locationOf(desExtractor().buildAsset(`map.${block.id}`, inputs)).flatMap(o => o.location.map?.layers ?? []);
        const [picture] = desExtractor().buildAsset(`painted.${block.id}`, inputs);
        if (!layer || picture?.kind !== 'image') throw new Error('no picture of the map');
        return (x: number, z: number): number => {
            const { u, v } = worldToMapPoint(layer, { x, y: 0, z, headingDeg: 0 });
            const sharp = picture.width / VIEW_W;
            return picture.pixels[(Math.floor(v * sharp) * picture.width + Math.floor(u * sharp)) * 4] ?? NaN;
        };
    };
    const blockAt = (area: number): DesBlock => {
        const block = DES_BLOCKS.find(b => b.area === area);
        if (!block) throw new Error('no block');
        return block;
    };
    it('DES-50: a picture lies on its outline, whose frame the pins widen', () => {
        const block = blockAt(0x02010000);
        const name = blockFile(block.area);
        const parts = [{ model: 'n0' }, { model: 'm1', type: 0 }, { model: 'body', type: 1, position: [90, 0, 5] as const, id: 10_250 }];
        const at = lightAt(block, [...fakeBlock(name, [FLOOR], parts, [{ part: 2 }]), ...pieceOf(name, [0, 0, 20, 20])]);
        expect([at(1, 1), at(19, 19)].every(v => v > 100)).toBe(true);
        expect([at(-3, 10), at(23, 10), at(60, 10)]).toEqual([0, 0, 0]);
    });
    it('DES-37, DES-52: a picture has a wall that isn’t there as any wall is, where the outline draws it', () => {
        const [[area, [id = 0] = []] = [0, []]] = FALSE_WALLS;
        const name = blockFile(area);
        const lane = slab(0, 0, 20, 3, 0);
        const solids = [lane, upright(0, -0.4, 20, -0.4, 0, 3), upright(0, 3.4, 20, 3.4, 0, 3)];
        const parts = [{ model: 'n0' }, { model: 'm1', type: 0 }, { model: 'wall', type: 1, id, position: [10, 0, 1.5] as const }];
        const at = lightAt(blockAt(area), [...fakeBlock(name, [lane], parts, undefined, solids), ...pieceOf(name, [0, -1, 20, 4])]);
        expect([at(8, 1.5), at(12, 1.5)].every(v => v > 100)).toBe(true);
        expect(at(10, 1.5)).toBeLessThan(at(8, 1.5) / 2);
        /* and where the collision that says how wide it is can't be had, no picture: the way behind it would show */
        const without = [...disc().filter(f => f.name.startsWith('mapstudio/m01') || f.name.startsWith('m01')), ...pieceOf('m01_00_00_00', [0, 0, 20, 20]), ...fakeBlock(name, [lane], parts, undefined, solids).filter(f => !f.name.endsWith('.hkxfilebnd')), ...pieceOf(name, [0, -1, 20, 4])];
        const block = blockAt(area);
        const { assets, notes } = desExtractor().listAssets(without, 'folder');
        expect(assets.map(a => a.id)).toEqual(['map.the-nexus', `map.${block.id}`, 'painted.the-nexus']);
        expect(notes).toContain(`${block.name}: its collision file (.hkxfilebnd) is missing, so its map is only an outline`);
        expect(() => desExtractor().buildAsset(`painted.${block.id}`, without)).toThrow(/no picture/);
    });
    it('says what folder it needs when none of the files are there', () =>
        expect(desExtractor().listAssets([], 'folder')).toEqual({ assets: [], notes: [expect.stringMatching(/PS3_GAME\/USRDIR\/map/)] }));
    it('refuses a map it doesn’t know', () => expect(() => desExtractor().buildAsset('map.nowhere', disc())).toThrow(/no asset/));
    it('DES-22: draws and frames the Nexus’s hall and what is over it alone, and every other part whole', () => {
        const drop: FakeMesh = { vertices: [[0, -400, 0], [1, 0, 0], [1, -400, 1]], triangles: [[0, 1, 2]] };
        const lowest = (block: DesBlock) => {
            const inputs = fakeBlock(blockFile(block.area), [slab(-150, -150, 150, 150, -400), drop, FLOOR]);
            const [location] = locationOf(desExtractor().buildAsset(`map.${block.id}`, inputs));
            const layer = location?.location.map?.layers[0];
            return { from: layer?.yRange?.[0], scale: layer?.affine[0] ?? 0 };
        };
        const all = DES_BLOCKS.map(b => ({ id: b.id, ...lowest(b) }));
        const [nexus, ...others] = [...all.filter(b => b.id === 'the-nexus'), ...all.filter(b => b.id !== 'the-nexus')];
        expect(nexus?.from).toBe(-100);
        expect(others.map(b => b.from)).toEqual(others.map(() => -500));
        /* its size gives nothing away either */
        for (const { scale } of others) expect(nexus?.scale).toBeGreaterThan(scale * 5);
    }, 60_000);
});

/*
 * On the player's own disc (its PS3_GAME/USRDIR/map folder, or a copy, in DES_MAP): the readers' layout
 * facts, which a hand-made disc only repeats, and what the README says of the floors.
 */
const DES_MAP = process.env.DES_MAP;
describe.runIf(DES_MAP)('DES-18, DES-19: the maps of the disc', () => {
    const fromDisc = (block: DesBlock): InputFile[] =>
        ['mapstudio/%.msb', '%/%.nvmbnd', '%/%.hkxfilebnd'].map(p => p.replaceAll('%', blockFile(block.area))).map(name => inputFile(name, fs.readFileSync(path.join(DES_MAP ?? '', name))));
    const floorOf = (block: DesBlock) => {
        const [msb, nvm] = fromDisc(block);
        if (!msb || !nvm) throw new Error('no files');
        return readFloor(msb.read(0, msb.size), nvm.read(0, nvm.size));
    };
    it('DES-50: has every texture archive the cog looks for, no other, and a model for every piece placed', () => {
        for (const b of DES_BLOCKS) {
            const [world, part] = [blockFile(b.area).slice(0, 3), blockFile(b.area)];
            const there = (folder: string, ending: string) => fs.readdirSync(path.join(DES_MAP ?? '', folder)).filter(f => f.endsWith(ending));
            expect(archivesOf(b.area >>> 24), b.id).toEqual(there(world, '.tpf').sort());
            const [msb] = fromDisc(b);
            if (!msb) throw new Error('no files');
            const models = new Set(there(part, '.flver').map(f => f.toLowerCase()));
            const placed = readMsb(msb.read(0, msb.size)).filter(p => p.type === 0).map(p => `${p.model}.flver`.toLowerCase());
            expect([...new Set(placed)].filter(m => !models.has(m)), b.id).toEqual([]);
        }
    });
    it('builds all twenty, each output one the core takes', () => {
        for (const b of DES_BLOCKS) expect(desExtractor().buildAsset(`map.${b.id}`, fromDisc(b)).every(isValidAssetOutput), b.id).toBe(true);
    }, 300_000);
    it('DES-36: has nothing to say of any file, and tells walls and drops apart in every part', () => {
        expect(desExtractor().listAssets(DES_BLOCKS.flatMap(fromDisc), 'folder').notes).toEqual([ONLY_OUTLINES]);
        const drops: string[] = [];
        for (const b of DES_BLOCKS) {
            const [msb, , hkx] = fromDisc(b);
            if (!msb || !hkx) throw new Error('no files');
            const sides = [...openSides(drawnFloor(b, floorOf(b))).values()].flat();
            const shut = readMsb(msb.read(0, msb.size)).filter(p => (FALSE_WALLS.get(b.area) ?? []).includes(p.id));
            const { sorted, closed } = readCollision(msb.read(0, msb.size), hkx.read(0, hkx.size), sides, shut.map(p => p.position));
            const kinds = new Set(sorted(sides).map(e => e.kind));
            expect(kinds, b.id).toContain('wall');
            if (kinds.has('drop')) drops.push(b.id);
            /* DES-37: each of the walls that aren't there is placed once, and shut */
            expect(shut.map(p => p.id).sort(), b.id).toEqual([...(FALSE_WALLS.get(b.area) ?? [])].sort());
            expect(closed, b.id).toHaveLength(shut.length);
        }
        /* a level that is known for its falls, and not one that has none */
        expect(drops).toContain('valley-of-defilement-1');
        expect(drops).toContain('tower-of-latria-2');
    }, 300_000);
    it('pins treasures on every part, by its ground, with no text but the one word', () => {
        const taken: string[] = [];
        const refused: unknown[] = [];
        for (const b of DES_BLOCKS) {
            const outputs = desExtractor().buildAsset(`map.${b.id}`, fromDisc(b));
            const pins = treasuresOf(outputs);
            expect(pins.length, b.id).toBeGreaterThan(0);
            const [msb] = fromDisc(b);
            if (!msb) throw new Error('no files');
            /* a part to walk on is never what a treasure lies on: the part before or after would be one, somewhere */
            const under = readMsb(msb.read(0, msb.size)).filter(p => p.type === PART_NAVMESH).map(p => p.position.join());
            for (const t of readTreasures(msb.read(0, msb.size))) expect(under, b.id).not.toContain(t.position.join());
            const placed = readTreasures(msb.read(0, msb.size));
            refused.push(...placed.filter(t => !isTreasureFlag(t.id)));
            expect(pins, b.id).toHaveLength(placed.filter(t => isTreasureFlag(t.id)).length);
            /* each is by the ground drawn, not somewhere the game parks it */
            const corners = drawnFloor(b, floorOf(b)).flatMap(t => t.at);
            for (const { world } of pins) expect(Math.min(...corners.map(c => Math.hypot(...c.map((v, i) => v - (world[i] ?? NaN))))), b.id).toBeLessThan(50);
            /* and on the drawing */
            const layers = locationOf(outputs).flatMap(o => o.location.map?.layers ?? []);
            for (const l of layers)
                for (const { u, v } of l.landmarks.map(({ world: [x, y, z] }) => worldToMapPoint(l, { x, y, z, headingDeg: 0 }))) {
                    expect(Math.abs(u - VIEW_W / 2), b.id).toBeLessThan(VIEW_W / 2);
                    expect(Math.abs(v - VIEW_H / 2), b.id).toBeLessThan(VIEW_H / 2);
                }
            expect(new Set(pins.map(p => p.label)), b.id).toEqual(new Set(['Treasure']));
            for (const p of pins) taken.push(JSON.stringify(p.collectedBy));
        }
        /* the one marked as not to be had, and no more */
        expect(refused).toHaveLength(1);
        /* each its own flag: two that shared one would be marked together */
        expect(new Set(taken).size).toBe(taken.length);
    }, 300_000);
    it('DES-25: pins the archstone each demon leaves, by its ground, and the ones to arrive at in the parts the README names', () => {
        const arrivals: string[] = [];
        const ids: string[] = [];
        for (const b of DES_BLOCKS.filter(x => PART_DEMON.has(x.area))) {
            const pins = locationOf(desExtractor().buildAsset(`map.${b.id}`, fromDisc(b))).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks));
            const stones = pins.filter(p => p.category === 'archstones');
            expect(stones.filter(p => p.id.startsWith('archstone-left-')).map(p => p.hiddenWhen !== undefined), b.id).toEqual([true]);
            const corners = drawnFloor(b, floorOf(b)).flatMap(t => t.at);
            for (const { world } of stones) expect(Math.min(...corners.map(c => Math.hypot(...c.map((v, i) => v - (world[i] ?? NaN))))), b.id).toBeLessThan(50);
            arrivals.push(...stones.filter(p => p.id.startsWith('archstone-arrival-')).map(() => b.name));
            ids.push(...stones.map(p => p.id));
        }
        expect(arrivals.sort()).toEqual(['Boletarian Palace, part 1', 'Shrine of Storms, part 1', 'Stonefang Tunnel, part 1', 'Valley of Defilement, part 1']);
        /* a waypoint is kept by the id alone, so two parts' stones never share one */
        expect(new Set(ids).size).toBe(ids.length);
    }, 300_000);
    it('DES-66: finds each of the Nexus’s archstones on the disc, by the ground drawn', () => {
        const nexus = DES_BLOCKS.find(b => b.id === 'the-nexus');
        if (!nexus) throw new Error('no Nexus');
        const layers = locationOf(desExtractor().buildAsset('map.the-nexus', fromDisc(nexus))).flatMap(o => o.location.map?.layers ?? []);
        const on = layers.map(l => l.landmarks.filter(p => p.category === 'archstones'));
        /* the hall's own level has all five worlds */
        expect(new Set(on[0]?.map(p => p.opensPlace))).toEqual(new Set(NEXUS_STONES.map(s => s.parts[0])));
        const stones = on.flat().filter(p => !p.id.endsWith('-below'));
        expect(stones.map(p => p.id).sort()).toEqual(NEXUS_STONES.map(s => s.pinId).sort());
        const corners = drawnFloor(nexus, floorOf(nexus)).flatMap(t => t.at);
        for (const { id, world } of stones) expect(Math.min(...corners.map(c => Math.hypot(...c.map((v, i) => v - (world[i] ?? NaN))))), id).toBeLessThan(5);
    }, 300_000);
    it('DES-60: finds everyone Missions sends the player to on the disc, by the ground drawn', () => {
        for (const b of DES_BLOCKS) {
            const people = locationOf(desExtractor().buildAsset(`map.${b.id}`, fromDisc(b))).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks.filter(p => p.category === 'people')));
            expect(people, b.id).toHaveLength(PERSON_PLACES.filter(p => p.area === b.area).length);
            const corners = drawnFloor(b, floorOf(b)).flatMap(t => t.at);
            for (const { id, world } of people) expect(Math.min(...corners.map(c => Math.hypot(...c.map((v, i) => v - (world[i] ?? NaN))))), id).toBeLessThan(12);
        }
    }, 300_000);
    it('DES-67: finds the one a step sends the player up Latria’s tower to, over the church’s fog and by the ground drawn', () => {
        const b = DES_BLOCKS.find(x => x.area === REVIVER.area);
        if (!b) throw new Error('no Latria');
        const pins = locationOf(desExtractor().buildAsset(`map.${b.id}`, fromDisc(b))).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks));
        const at = (id: string) => pins.find(p => p.id === id)?.world ?? [NaN, NaN, NaN];
        const [x, y, z] = at(REVIVER.pinId);
        expect(y).toBeGreaterThan(at(wayPinId(b.area, 1999))[1]);
        const corners = drawnFloor(b, floorOf(b)).flatMap(t => t.at);
        expect(Math.min(...corners.map(c => Math.hypot(c[0] - x, c[1] - y, c[2] - z)))).toBeLessThan(12);
    }, 300_000);
    it('DES-69: finds each chain’s tower on the disc by the ground drawn, apart from the other and from the demon’s fog', () => {
        const b = DES_BLOCKS.find(x => x.area === CHAINS.first.area);
        if (!b) throw new Error('no Latria');
        const pins = locationOf(desExtractor().buildAsset(`map.${b.id}`, fromDisc(b))).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks));
        const spots = [CHAINS.first.pinId, CHAINS.second.pinId, wayPinId(b.area, 1998)].map(id => pins.find(p => p.id === id)?.world ?? [NaN, NaN, NaN]);
        const corners = drawnFloor(b, floorOf(b)).flatMap(t => t.at);
        const apart = (a: readonly number[], c: readonly number[]) => Math.hypot(...a.map((v, i) => v - (c[i] ?? NaN)));
        for (const at of spots.slice(0, 2)) expect(Math.min(...corners.map(c => apart(at, c)))).toBeLessThan(12);
        const [first = [], second = [], fog = []] = spots;
        for (const [a, c] of [[first, second], [first, fog], [second, fog]] as const) expect(apart(a, c)).toBeGreaterThan(50);
    }, 300_000);
    it('DES-69: the first chain’s tower stands on the start’s own ground, and the second in the swamp the lifts go down to', () => {
        const b = DES_BLOCKS.find(x => x.area === CHAINS.first.area);
        const [msb] = b ? fromDisc(b) : [];
        if (!b || !msb) throw new Error('no Latria');
        const pins = locationOf(desExtractor().buildAsset(`map.${b.id}`, fromDisc(b))).flatMap(o => (o.location.map?.layers ?? []).flatMap(l => l.landmarks));
        const at = (id: string): Vec3 => pins.find(p => p.id === id)?.world ?? [NaN, NaN, NaN];
        const apart = (p: Vec3, q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        const lowest = (spots: readonly Vec3[]): Vec3 => spots.reduce((low, p) => (p[1] < low[1] ? p : low), [NaN, Infinity, NaN]);
        const ground = drawnFloor(b, floorOf(b)).map(t => t.at);
        /* where the part puts the player: the other is by the archstone won from its demon, right past the fog */
        const PART_PLAYER = 4;
        const fog = at(wayPinId(b.area, 1998));
        const start = readMsb(msb.read(0, msb.size)).flatMap(p => (p.type === PART_PLAYER ? [p.position] : [])).reduce((far, p) => (apart(p, fog) > apart(far, fog) ? p : far), fog);
        const swamp = lowest(pins.filter(p => p.label === 'Lift').map(p => p.world));
        const halfway = (start[1] + swamp[1]) / 2;
        /* all the ground a walk from a spot gets to over these pieces, corner to corner */
        const walked = (from: Vec3, over: ReadonlyArray<Triangle['at']>): Vec3[] => {
            const key = (c: Vec3) => c.map(v => Math.round(v * 10)).join();
            const pieces = new Map<string, Array<Triangle['at']>>();
            for (const t of over) for (const c of t) pieces.set(key(c), [...(pieces.get(key(c)) ?? []), t]);
            const first = over.flat().reduce((near, c) => (apart(c, from) < apart(near, from) ? c : near));
            const seen = new Map([[key(first), first]]);
            /* a Map's walk takes in what is added on the way */
            for (const [k] of seen) for (const next of (pieces.get(k) ?? []).flat()) if (!seen.has(key(next))) seen.set(key(next), next);
            return [...seen.values()];
        };
        const [high, low] = [walked(start, ground.filter(t => t.every(c => c[1] > halfway))), walked(swamp, ground.filter(t => t.every(c => c[1] < halfway)))];
        /* the lowest ground under each top: a wall of five metres also joins the second's top to the start's ground and the files don’t say whether he can climb it */
        const [first, second] = [CHAINS.first, CHAINS.second].map(({ pinId }) => lowest(ground.flat().filter(c => Math.hypot(c[0] - at(pinId)[0], c[2] - at(pinId)[2]) < 12)));
        const gets = (ways: readonly Vec3[], to: Vec3 = [NaN, NaN, NaN]) => ways.some(c => apart(c, to) < 1);
        expect({ first: [gets(high, first), gets(low, first)], second: [gets(high, second), gets(low, second)] }).toEqual({ first: [true, false], second: [false, true] });
        /* the start and the swamp are where the walks began, not somewhere near by chance */
        for (const [ways, from] of [[high, start], [low, swamp]] as const) expect(ways.some(c => apart(c, from) < 8)).toBe(true);
    }, 300_000);
    it('DES-61: draws ground under each treasure and person the disc has solid ground for, and moves no level', () => {
        const bare: string[] = [];
        for (const b of DES_BLOCKS) {
            const outputs = desExtractor().buildAsset(`map.${b.id}`, fromDisc(b));
            const layers = locationOf(outputs).flatMap(o => o.location.map?.layers ?? []);
            expect(layers.slice(1).map(l => l.yRange?.[0]), b.id).toEqual(cutFloors(drawnFloor(b, floorOf(b))).cuts);
            for (const l of layers) {
                const drawing = outputs.flatMap(o => (o.kind === 'floorplan' && o.id === l.id ? [o.drawing] : []))[0];
                if (!drawing?.heights) throw new Error('no ground');
                const { triangles } = decodeHeights(drawing.heights.data);
                const at = (i: number): Vec3 => [triangles[i] ?? NaN, triangles[i + 2] ?? NaN, triangles[i + 1] ?? NaN];
                const ground = Array.from({ length: triangles.length / 9 }, (_, i): Triangle => ({ at: [at(i * 9), at(i * 9 + 3), at(i * 9 + 6)], piece: 0 }));
                const scale = l.affine[0];
                const spots = l.landmarks.filter(p => p.category === 'treasures' || p.category === 'people').map(({ world: [x, y, z] }) => ({ x, y, z, ...worldToMapPoint(l, { x, y, z, headingDeg: 0 }) }));
                const about = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const;
                for (const { u, v, y } of spots)
                    if (!about.some(([i, j]) => ground.some(t => Math.abs((groundAt(t, u + i * scale, v + j * scale) ?? NaN) - y) < 2.6))) bare.push(l.id);
            }
        }
        /* the others lie on an object, or over ground further below than a step: which would only say something else */
        expect(bare.length).toBeLessThan(16);
        expect(bare.filter(id => /^(the-nexus|shrine-of-storms-3|stonefang-tunnel-1|valley)/.test(id))).toEqual([]);
    }, 300_000);
    it('DES-32: finds every way of the table on the disc, by the ground drawn', () => {
        for (const b of DES_BLOCKS) {
            const pins = waysOf(desExtractor().buildAsset(`map.${b.id}`, fromDisc(b)));
            const { ways, ladders } = PART_WAYS.get(b.area) ?? { ways: [], ladders: [] };
            expect(pins.length, b.id).toBeGreaterThanOrEqual(ways.length + ladders.length);
            const corners = drawnFloor(b, floorOf(b)).flatMap(t => t.at);
            for (const { id, world } of pins) expect(Math.min(...corners.map(c => Math.hypot(...c.map((v, i) => v - (world[i] ?? NaN))))), id).toBeLessThan(12);
        }
    }, 300_000);
    it('has ground over ground on a level only in the parts the README names', () => {
        const some = DES_BLOCKS.filter(b => cutFloors(drawnFloor(b, floorOf(b))).unparted > 0.025);
        expect(some.map(b => b.name).sort()).toEqual(['Shrine of Storms, part 2', 'Stonefang Tunnel, part 2', 'Valley of Defilement, part 1']);
    }, 300_000);
    it('draws only some of the Nexus, and all of its hall’s pieces from their lowest ground up', () => {
        const nexus = DES_BLOCKS.find(b => b.id === 'the-nexus');
        if (!nexus) throw new Error('no Nexus');
        const whole = floorOf(nexus);
        const drawn = drawnFloor(nexus, whole);
        const lowest = (floor: readonly Triangle[]) => bounds(floor.flatMap(t => t.at.map(p => p[1])))[0];
        expect(drawn.length).toBeGreaterThan(0);
        expect(lowest(drawn)).toBeGreaterThan(lowest(whole) + 100);
    }, 60_000);
});
