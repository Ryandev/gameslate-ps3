import fs from 'node:fs';
import path from 'node:path';
import { actorLabelToSlug, declaresFile, isValidAssetOutput, type AssetOutput, type InputFile } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { PART_DEMON } from '../archstones.js';
import { board, colour, fakeChr, fakeFlver, fakeMenu, fakeScreen, fakeTpf, flat, type FakeBone, type FakeSurface } from '../fixtures/fake-chr.js';
import { fakeBlock, fakeBnd, inputFile, slab } from '../fixtures/fake-disc.js';
import { DES_BOSSES, DES_MANUAL } from '../manual.js';
import { DES_SCREEN, DES_SCREEN_PICTURE_ID } from '../on-screen-text.js';
import { DES_PEOPLE_NAMES } from '../people.js';
import { DEMON_PICTURES, demonModels, enemyPictureId, FACE_PICTURES, PERSON_PICTURES } from '../ref-pictures.js';
import manifest from '../../manifest.json' with { type: 'json' };
import { blockFile, desExtractor, ENEMY_FILES, PICTURE_ASSETS } from './assets.js';
import { listBnd, readMsb } from './files.js';
import { readModel } from './flver.js';
import { SCREEN_FILE } from './on-screen.js';
import { demonStill, FACE_SIDE, figuresOf, modelFile, screenFile } from './pictures.js';
import { joints, moveSurface, posed } from './pose.js';
import { screenPart, shrunk } from './screens.js';
import { renderStill, STILL_HEIGHT, STILL_WIDTH } from './still.js';
import { decode, readTextures, type Picture } from './textures.js';

/* drawing every picture is slow and synchronous; room for a loaded machine, not a budget */
const DRAW_ALL_MS = 120_000;

const pixel = (p: Picture, x: number, y: number): number[] => [...p.pixels.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
const RED = colour(31, 0, 0);
const GREEN = colour(0, 63, 0);
const BLUE = colour(0, 0, 31);
const section = (id: string) => DES_MANUAL.find(s => s.id === id)?.entries ?? [];
const drawnEntries = () => [...section('people'), ...section('demons')].filter(e => e.icon !== undefined);

describe('DES-30: the disc’s pictures', () => {
    const block = [...[RED & 255, RED >> 8, BLUE & 255, BLUE >> 8], 0b11100100, 0, 0, 0];
    const one = (format: number, data: number[]) => {
        const t = readTextures(fakeTpf([{ name: 'A', width: 4, height: 4, format, data }])).get('a');
        if (!t) throw new Error('no texture');
        return decode(t);
    };
    it('mix a block’s two colours in thirds', () =>
        expect([0, 1, 2, 3].map(x => pixel(one(0, block), x, 0))).toEqual([[255, 0, 0, 255], [0, 0, 255, 255], [170, 0, 85, 255], [85, 0, 170, 255]]));
    it('are clear where a block with its colours the other way round says so', () => {
        const other = [...[BLUE & 255, BLUE >> 8, RED & 255, RED >> 8], 0b11100100, 0, 0, 0];
        const p = one(1, other);
        expect(pixel(p, 2, 0)).toEqual([127, 0, 127, 255]);
        expect(pixel(p, 3, 0)[3]).toBe(0);
    });
    it('read how clear each pixel is where a format says it', () => {
        /* ends 255 and 0, codes 0, 1, 2 and 7 along the first row */
        const bits = 0 | (1 << 3) | (2 << 6) | (7 << 9);
        const p = one(5, [255, 0, bits & 255, bits >> 8, 0, 0, 0, 0, ...block]);
        expect([0, 1, 2, 3].map(x => pixel(p, x, 0)[3])).toEqual([255, 0, 218, 36]);
    });
    it('can be read in part', () => {
        const t = readTextures(fakeTpf([{ name: 'a', width: 8, height: 8, data: [RED, GREEN, BLUE, RED].flatMap(flat) }])).get('a');
        if (!t) throw new Error('no texture');
        const p = decode(t, 3, 3, 2, 2);
        expect([pixel(p, 0, 0), pixel(p, 1, 0), pixel(p, 0, 1), pixel(p, 1, 1)].map(c => c.indexOf(255))).toEqual([0, 1, 2, 0]);
    });
    it('leave out a format no model’s colours use, and refuse what is no archive or is cut short', () => {
        expect(readTextures(fakeTpf([{ name: 'a', width: 4, height: 4, format: 9, data: flat(RED) }])).size).toBe(0);
        expect(() => readTextures(Uint8Array.of(65, 65, 0))).toThrow(/TPF/);
        expect(() => readTextures(fakeTpf([{ name: 'a', width: 4, height: 4, data: flat(RED) }]).slice(0, -1))).toThrow(/past its end/);
    });
    it('come from archives of either entry length', () => {
        for (const flags of [0x2e, 0x0e]) expect(listBnd(fakeBnd([['N:\\A.flver', Uint8Array.of(1)], ['b.tpf', Uint8Array.of(2)]], flags)).map(f => [f.name, ...f.bytes])).toEqual([['a.flver', 1], ['b.tpf', 2]]);
        expect(() => listBnd(fakeBnd([['a', Uint8Array.of(1)]], 0x40))).toThrow(/flags 0x40/);
    });
});

describe('DES-30: a character’s model', () => {
    const BONES: FakeBone[] = [{ name: 'Root', translation: [0, 1, 0] }, { name: 'R Arm', parent: 0, translation: [1, 0, 0] }, { name: 'R Hand', parent: 1, translation: [1, 0, 0] }];
    const corner = (x: number, bone: number) => ({ at: [x, 1, 0] as const, bones: [bone] });
    const arm: FakeSurface = { texture: 'Skin', vertices: [corner(0, 1), corner(1, 0), corner(2, 0), corner(3, 2)], strip: [0, 1, 2, 3, 0xffff, 1, 2, 3], palette: [1, 0, 2] };

    it('has its bones, and its corners with their picture, normals and bones', () => {
        const model = readModel(fakeFlver(BONES, [{ ...arm, vertices: arm.vertices.map((v, i) => ({ ...v, uv: [i, -i] as const, weights: [0.75, 0.25] })) }, board(undefined)]));
        expect(model.bones.map(b => [b.name, b.parent])).toEqual([['root', -1], ['r arm', 0], ['r hand', 1]]);
        const [s, bare] = model.surfaces;
        expect(s?.texture).toBe('skin');
        expect(bare?.texture).toBeUndefined();
        expect([...(s?.positions ?? [])]).toEqual([0, 1, 0, 1, 1, 0, 2, 1, 0, 3, 1, 0]);
        expect([...(s?.normals.subarray(0, 3) ?? [])]).toEqual([0, 0, -1]);
        expect([...(s?.uvs ?? [])].map(n => n + 0)).toEqual([0, 0, 1, -1, 2, -2, 3, -3]);
        expect([0, 4, 12].map(i => s?.bones[i])).toEqual([0, 1, 2]);
        expect(s?.weights[1]).toBeCloseTo(0.25, 3);
    });
    it('is made of strips, every other triangle turned, begun again at each break', () =>
        expect([...(readModel(fakeFlver(BONES, [arm])).surfaces[0]?.triangles ?? [])]).toEqual([0, 1, 2, 2, 1, 3, 1, 2, 3]));
    it('hangs a surface without bones of its own from its one bone', () => {
        const s = readModel(fakeFlver(BONES, [{ ...board('a'), onlyBone: 2 }])).surfaces[0];
        expect([s?.bones[0], s?.weights[0], s?.weights[1]]).toEqual([2, 1, 0]);
    });
    it('is refused where it is another file', () => expect(() => readModel(fakeTpf([]))).toThrow(/FLVER/));

    it('stands as asked: a turned bone takes what hangs from it along, and nothing else', () => {
        const model = readModel(fakeFlver(BONES, [arm]));
        expect(joints(model.bones)).toEqual([[0, 1, 0], [1, 1, 0], [2, 1, 0]]);
        const [s] = model.surfaces;
        if (!s) throw new Error('no surface');
        const at = (turns: Parameters<typeof posed>[1]) => [...moveSurface(s, posed(model.bones, turns)).positions].map(n => Math.round(n * 1000) / 1000 + 0);
        /* the arm swung up about its shoulder at (1, 1), then the hand bent forward about where the wrist went */
        expect(at([{ bone: 'r arm', roll: 90 }])).toEqual([0, 1, 0, 1, 1, 0, 1, 2, 0, 1, 3, 0]);
        expect(at([{ bone: 'r arm', roll: 90 }, { bone: 'r hand', pitch: 90 }]).slice(9)).toEqual([1, 2, 1]);
        expect(() => posed(model.bones, [{ bone: 'tail' }])).toThrow(/no bone tail/);
    });
    it('turns a bone across the body too, and finds a joint past one modelled turned', () => {
        const bones: FakeBone[] = [{ name: 'root', rotation: [0, 0, Math.PI / 2] }, { name: 'tip', parent: 0, translation: [1, 0, 0] }];
        const model = readModel(fakeFlver(bones, [{ ...arm, vertices: [0, 1, 2, 3].map(x => ({ at: [x, 1, 0] as const, bones: [0] })), palette: [1] }]));
        const [s] = model.surfaces;
        if (!s) throw new Error('no surface');
        joints(model.bones)[1]?.forEach((n, i) => expect(n).toBeCloseTo([0, 1, 0][i] ?? NaN, 5));
        /* about the tip, at (0, 1): the corner a metre to the side goes to the front */
        const moved = moveSurface(s, posed(model.bones, [{ bone: 'tip', yaw: 90 }])).positions.subarray(3, 6);
        moved.forEach((n, i) => expect(n).toBeCloseTo([0, 1, -1][i] ?? NaN, 5));
    });
    it('leaves out a surface whose picture its archive has not', () => {
        const model = fakeFlver(BONES, [board('skin'), board('elsewhere')]);
        expect(figuresOf(fakeChr(model, [{ name: 'Skin', width: 4, height: 4, data: flat(RED) }]))).toHaveLength(1);
        expect(() => figuresOf(fakeBnd([['a.flver', model]]))).toThrow(/no \.tpf/);
    });
});

describe('DES-30: a still', () => {
    const solid = (c: readonly [number, number, number]): Picture => ({ width: 1, height: 1, pixels: Uint8Array.of(...c, 255) });
    const figure = (c: readonly [number, number, number], x: readonly [number, number], z = 0, height = 2) => {
        const s = readModel(fakeFlver([], [board('a', x, height, z)])).surfaces[0];
        if (!s) throw new Error('no surface');
        return { ...s, picture: solid(c) };
    };
    const hue = (p: Picture, share: number) => {
        const c = pixel(p, Math.floor(p.width * share), p.height >> 1).slice(0, 3);
        return c.indexOf(Math.max(...c));
    };
    it('faces the viewer, unmirrored, the nearer over the further', () => {
        const front = renderStill([figure([200, 0, 0], [-1, 0]), figure([0, 200, 0], [0, 1]), figure([0, 0, 200], [-0.2, 0.2], -1), figure([0, 0, 200], [-1, 1], 1)], { turn: 0, above: 0 });
        expect([hue(front, 0.1), hue(front, 0.5), hue(front, 0.9)]).toEqual([0, 2, 1]);
    });
    it('is cut to the part asked for, as large as fits', () => {
        const all = [figure([200, 0, 0], [-4, 0], 0, 1), figure([0, 200, 0], [0, 4], 0, 1)];
        const whole = renderStill(all, { turn: 0, above: 0 });
        expect(whole.width).toBe(STILL_WIDTH);
        const right = renderStill(all, { turn: 0, above: 0, cut: { left: 0.5, right: 0.6 } });
        expect([right.height, hue(right, 0.1), hue(right, 0.9)]).toEqual([STILL_HEIGHT, 1, 1]);
    });
    /* a flat piece by its four corners */
    const piece = (c: readonly [number, number, number], corners: readonly (readonly [number, number, number])[]) => ({
        positions: Float32Array.from(corners.flat()),
        normals: Float32Array.from(corners.flatMap(() => [0, 1, 0])),
        uvs: new Float32Array(8),
        triangles: Uint32Array.of(0, 1, 2, 1, 2, 3),
        picture: solid(c),
    });
    const at = (p: Picture, x: number, y: number) => pixel(p, Math.floor(p.width * x), Math.floor(p.height * y));
    it('turned about, shows its right side, that side nearest and its front to the viewer’s right', () => {
        const side = (z0: number, z1: number, x = 0) => [[x, 0, z0], [x, 0, z1], [x, 1, z0], [x, 1, z1]] as const;
        const p = renderStill([piece([200, 0, 0], side(-1, 0)), piece([0, 200, 0], side(0, 1)), piece([0, 0, 200], side(-0.2, 0.2, -1))], { turn: 90, above: 0 });
        expect([0.25, 0.5, 0.75].map(x => hue(p, x))).toEqual([1, 2, 0]);
    });
    it('seen from above, has what is nearer lower down', () => {
        const floor = (z0: number, z1: number) => [[-1, 0, z0], [1, 0, z0], [-1, 0, z1], [1, 0, z1]] as const;
        const p = renderStill([piece([200, 0, 0], floor(-1, 0)), piece([0, 200, 0], floor(0, 1))], { turn: 0, above: 45 });
        expect([at(p, 0.5, 0.25)[1], at(p, 0.5, 0.75)[0]].every(v => (v ?? 0) > 0)).toBe(true);
    });
    it('is cut from the top and the bottom, and is as light as asked', () => {
        const wall = (y0: number, y1: number) => [[-1, y0, 0], [1, y0, 0], [-1, y1, 0], [1, y1, 0]] as const;
        const all = [piece([50, 0, 0], wall(2, 3)), piece([0, 50, 0], wall(1, 2)), piece([0, 0, 50], wall(0, 1))];
        const middle = renderStill(all, { turn: 0, above: 0, cut: { top: 0.35, bottom: 0.65 } });
        expect([at(middle, 0.5, 0.05), at(middle, 0.5, 0.95)].map(c => c.slice(0, 3).findIndex(v => v > 0))).toEqual([1, 1]);
        const lit = renderStill(all, { turn: 0, above: 0, light: 2 });
        expect((at(lit, 0.5, 0.5)[1] ?? 0) / (at(renderStill(all, { turn: 0, above: 0 }), 0.5, 0.5)[1] ?? 1)).toBeCloseTo(2, 1);
    });
    it('has those about it where they are set', () => {
        const archive = (c: number) => fakeChr(fakeFlver([], [board('a')]), [{ name: 'a', width: 4, height: 4, data: flat(c) }]);
        const p = demonStill({ model: 'big', view: { turn: 0, above: 0 }, crowd: { model: 'small', stand: [{ x: 4, z: 0, turn: 0 }] } }, m => archive(m === 'big' ? RED : GREEN));
        expect([hue(p, 0.1), hue(p, 0.9)]).toEqual([0, 1]);
    });
    it('is clear where nothing is, with whole colours to its edge, and never empty', () => {
        const p = renderStill([figure([200, 0, 0], [-1, 1])], { turn: 0, above: 0 });
        expect(pixel(p, 0, 0)).toEqual([0, 0, 0, 0]);
        const green = figure([0, 0, 0], [-1, 1]);
        expect(() => renderStill([{ ...green, picture: { width: 1, height: 1, pixels: Uint8Array.of(1, 1, 1, 0) } }], { turn: 0, above: 0 })).toThrow(/shows nothing/);
        expect(() => renderStill([], { turn: 0, above: 0 })).toThrow(/nothing to draw/);
    });
});

describe('DES-31: a loading screen', () => {
    /* red by how far across, green by how far down */
    const across = (x: number) => Math.floor((x * 32) / 1280);
    const down = (y: number) => Math.floor((y * 64) / 720);
    const sheet = readTextures(fakeScreen('07', (x, y) => colour(across(x), Math.max(0, down(y)), 0))).get('07');
    if (!sheet) throw new Error('no screen');
    it('is put together from its sheet, the columns past the edge read off the foot', () => {
        const part = screenPart(sheet, 900, 100, 300, 400);
        for (const [x, y] of [[0, 0], [60, 200], [123, 390], [124, 10], [200, 200], [299, 399]] as const) {
            const [r = 0, g = 0] = pixel(part, x, y);
            expect(Math.abs((r * 31) / 255 - across(900 + x)), `${x},${y} across`).toBeLessThanOrEqual(1);
            expect(Math.abs((g * 63) / 255 - down(100 + y)), `${x},${y} down`).toBeLessThanOrEqual(1);
        }
        expect(pixel(screenPart(sheet, 1100, 0, 100, 50), 5, 5)[0]).toBeGreaterThan(0);
        expect(() => screenPart(sheet, 1200, 0, 100, 50)).toThrow(/outside it/);
    });
    it('is made smaller by its means', () => {
        const wide = { width: 4, height: 1, pixels: Uint8Array.of(0, 0, 0, 255, 100, 0, 0, 255, 200, 0, 0, 255, 100, 0, 0, 255) };
        expect([...shrunk(wide, 2, 1).pixels]).toEqual([50, 0, 0, 255, 150, 0, 0, 255]);
    });
});

/* A disc whose every model is a board of its own colour beside a constant blue, and whose every screen is
 * one colour left of a place and another right of it, so a picture tells what it came from. */
const models = [...new Set(DES_BOSSES.flatMap(b => demonModels(DEMON_PICTURES[b])))];
const screens = [...new Set([...Object.values(PERSON_PICTURES), ...Object.values(FACE_PICTURES)].map(p => p.screen))];
const BLUE_PART = 5;
const own = (i: number): readonly [number, number] => [1 + (i % 4) * 2, 2 + Math.floor(i / 4) * 4];
const dyed = (i: number) => colour(...own(i), BLUE_PART);
const bonesOf = (model: string) => Object.values(DEMON_PICTURES).filter(p => p.model === model).flatMap(p => p.pose ?? []).map(t => t.bone);
const chrFiles = () =>
    models.map((m, i) => {
        const bones = ['root', ...new Set(bonesOf(m))].map(name => ({ name }));
        return inputFile(modelFile(m), fakeChr(fakeFlver(bones, [board('skin')]), [{ name: 'skin', width: 4, height: 4, data: flat(dyed(i)) }]));
    });
const menuFiles = () => [...screens.map((s, i) => inputFile(screenFile(s), fakeScreen(s, x => colour(...own(i), x < 700 ? 9 : 27)))), inputFile(SCREEN_FILE, fakeMenu())];
/* the ratios of red and green to blue, as a colour of `own` has them */
const ratios = ([r = 0, g = 0, b = 1]: readonly number[]) => [r / b, g / b];
const isOwn = (i: number, p: readonly number[], blue: number): boolean => {
    const [r, g] = own(i);
    const want = ratios([(r * 255) / 31, (g * 255) / 63, (blue * 255) / 31]);
    return ratios(p).every((v, k) => Math.abs(v - (want[k] ?? 0)) < 0.09);
};
const image = (o: AssetOutput | undefined) => {
    if (o?.kind !== 'image') throw new Error('no image');
    expect(isValidAssetOutput(o), o.id).toBe(true);
    return o;
};
const middle = (p: Picture) => pixel(p, p.width >> 1, p.height >> 1);

describe('DES-30, DES-31: what the build makes', () => {
    it(
        'draws each demon Ref names from its own model, under the picture its entry asks for',
        () => {
            const inputs = chrFiles();
            const { assets, notes } = desExtractor().listAssets(inputs, 'folder');
            expect(notes).toEqual([]);
            expect(assets.map(a => a.label)).toEqual(DES_BOSSES.map((_, i) => `Ref pictures: demons, ${i + 1} of ${DES_BOSSES.length}`));
            const both = assets.map(a => desExtractor().buildAsset(a.id, inputs).map(image));
            /* the same still twice: for its Ref page, and for the list of enemies (DES-40) */
            expect(both.map(([, second]) => second?.id)).toEqual(DES_BOSSES.map(enemyPictureId));
            for (const [icon, actor] of both) expect(actor).toEqual({ ...icon, id: actor?.id, purpose: 'actor' });
            const outputs = both.flatMap(([icon]) => icon ?? []);
            expect(outputs.map(o => o.id)).toEqual(section('demons').map(e => e.icon));
            outputs.forEach((o, i) => {
                const boss = DES_BOSSES[i];
                if (!boss) throw new Error('no demon');
                expect(o, boss).toMatchObject({ purpose: 'icon', encoding: { format: 'webp', lossless: true } });
                expect(o.width === STILL_WIDTH || o.height === STILL_HEIGHT, boss).toBe(true);
                const shown = new Set<string>();
                for (let at = 0; at < o.pixels.length; at += 4) {
                    const p = o.pixels.subarray(at, at + 4);
                    /* dark ones are rounded too far to tell */
                    if ((p[3] ?? 0) < 255 || (p[2] ?? 0) < 25) continue;
                    shown.add(models.filter((_, m) => isOwn(m, [...p], BLUE_PART)).join());
                }
                expect([...shown].sort(), boss).toEqual([...demonModels(DEMON_PICTURES[boss])].sort());
            });
        },
        DRAW_ALL_MS,
    );
    it(
        'cuts each person from their own screen, for Ref and for their dot',
        () => {
            const inputs = menuFiles();
            const { assets, notes } = desExtractor().listAssets(inputs, 'folder');
            expect([assets.map(a => a.id), notes]).toEqual([['pictures.characters', 'pictures.faces', 'pictures.screen'], []]);
            const [people = [], faces = [], screen = []] = assets.map(a => desExtractor().buildAsset(a.id, inputs).map(image));
            expect(people.map(o => o.id).sort()).toEqual(section('people').flatMap(e => e.icon ?? []).sort());
            /* under the name the Map gives a dot, as the app looks its picture up */
            expect(faces.map(o => o.id).sort()).toEqual(Object.entries(DES_PEOPLE_NAMES).flatMap(([id, name]) => (id in FACE_PICTURES ? [actorLabelToSlug(name)] : [])).sort());
            const check = (o: Picture & { id: string }, { screen, at: [left, , width] }: { screen: string; at: readonly [number, number, number] }) => {
                const x = left + (width >> 1);
                expect(isOwn(screens.indexOf(screen), middle(o), x < 700 ? 9 : 27), o.id).toBe(true);
            };
            Object.values(PERSON_PICTURES).forEach((p, i) => check(image(people[i]), p));
            Object.values(FACE_PICTURES).forEach((p, i) => check(image(faces[i]), p));
            expect(screen.map(o => [o.id, o.purpose, o.width, o.height])).toEqual([[DES_SCREEN_PICTURE_ID, 'icon', DES_SCREEN.width, DES_SCREEN.height]]);
            for (const o of people) expect([o.purpose, o.width, o.height], o.id).toEqual(['icon', STILL_WIDTH, STILL_HEIGHT]);
            for (const o of faces) expect([o.purpose, o.width, o.height], o.id).toEqual(['actor', FACE_SIDE, FACE_SIDE]);
        },
        DRAW_ALL_MS,
    );
    it('says which pictures a folder lacks the files for, by names that give nobody away', () => {
        const lacks = desExtractor().listAssets(chrFiles().filter(f => f.name !== modelFile('c5000')), 'folder');
        expect(lacks.assets).toHaveLength(DES_BOSSES.length - 1);
        expect(lacks.notes).toEqual([`Ref pictures: demons, 1 of ${DES_BOSSES.length}: no c5000/c5000.chrbnd, so no picture`]);
        expect(() => desExtractor().buildAsset('pictures.faces', [])).toThrow(/no 16\.tpf/);
        const names = [...section('demons').map(e => e.title), ...Object.values(DES_PEOPLE_NAMES)];
        for (const a of PICTURE_ASSETS) for (const name of names) expect(a.label.toLowerCase()).not.toContain(name.toLowerCase());
    });
    it('lists the maps before the pictures: a map is what a player waits for', () => {
        const ids = desExtractor().listAssets([...menuFiles(), ...fakeBlock('m01_00_00_00', [slab(0, 0, 1, 1, 0)])], 'files').assets.map(a => a.id);
        expect(ids).toEqual(['map.the-nexus', 'pictures.characters', 'pictures.faces', 'pictures.screen']);
    });
    it('DES-68: asks for its files by their kind, and for no other kind; every one it reads is among them', () => {
        const [maps, ...folders] = manifest.games[0]?.inputs ?? [];
        /* the maps' folder is the one built from by itself; the others only add to it */
        expect(maps).not.toHaveProperty('partial');
        expect(folders.map(f => [f.partial, f.files])).toEqual([[true, ['*/*.chrbnd']], [true, ['*.tpf']], [true, ['gameparam/*.param']]]);
        ['chr', 'menu', 'param'].forEach((name, i) => {
            expect(folders[i]?.folders.every(x => x.startsWith('~/') && x.endsWith(`/PS3_GAME/USRDIR/${name}`)), name).toBe(true);
        });
        const wanted = [...PICTURE_ASSETS.flatMap(a => a.files), ...ENEMY_FILES];
        const parts = (file: string): [string, string] => (file.includes('/') ? [file.slice(0, file.indexOf('/')), file.slice(file.indexOf('/') + 1)] : ['', file]);
        for (const file of wanted) expect(folders.filter(f => declaresFile(f.files, ...parts(file))), file).toHaveLength(1);
        for (const [sub, name] of [['', 'EBOOT.BIN'], ['c5001', 'c5001.anibnd'], ['', 'c5001.chrbnd'], ['other', 'npcparam.param'], ['gameparam', 'gameparam.parambnd']] as const)
            expect(folders.filter(f => declaresFile(f.files, sub, name)), `${sub}/${name}`).toEqual([]);
    });
    /* the folder now hands over every model, screen and table there is: the ones no asset is made from stay shut */
    it('DES-68: opens none of the files it has no use for', () => {
        const opened: string[] = [];
        const shut = (name: string): InputFile => ({ name, size: 64, read: () => { opened.push(name); return new Uint8Array(64); } });
        const strangers = ['c1000/c1000.chrbnd', '02.tpf', 'gameparam/bullet.param'].map(shut);
        for (const files of [chrFiles(), menuFiles()]) {
            const listed = desExtractor().listAssets([...files, ...strangers], 'folder');
            expect(listed).toEqual(desExtractor().listAssets(files, 'folder'));
        }
        desExtractor().buildAsset('pictures.screen', [...menuFiles(), ...strangers]);
        expect(opened).toEqual([]);
    });
});

describe('DES-30, DES-31: whose picture is whose', () => {
    it('shows a picture on an entry that has one alone, and names no demon the manual leaves out', () => {
        expect(section('demons').every(e => e.icon !== undefined && e.revealWhen !== undefined)).toBe(true);
        expect(section('people').filter(e => e.icon === undefined).map(e => e.title)).toEqual(
            ['Crestfallen Warrior', 'Stockpile Thomas', 'Ostrava of Boletaria', 'Biorr of the Twin Fangs', 'Yuria, the Witch', 'Graverobber Blige', 'Lord Rydell', 'Old King Doran'],
        );
        expect(new Set(drawnEntries().map(e => e.icon)).size).toBe(drawnEntries().length);
    });
    /* the captions, read off the screens themselves */
    it('takes each person from the screen captioned with their name', () => {
        const CAPTIONED: Readonly<Record<string, string>> = { '01': 'biorr', '03': 'freke', '05': 'urbain', '06': 'boldwin ed', '08': 'miralda', '09': 'satsuki', '10': 'rydell', '13': 'yurt', '14': 'mephistopheles', '15': 'monumental', '16': 'maiden maiden-in-black' };
        for (const [id, { screen }] of [...Object.entries(PERSON_PICTURES), ...Object.entries(FACE_PICTURES)]) expect(CAPTIONED[screen]?.split(' '), id).toContain(id);
    });
    it('keeps the two smiths of one screen apart: Boldwin on the left, Ed on the right', () => {
        for (const pictures of [PERSON_PICTURES, FACE_PICTURES]) {
            const [boldwin, ed] = [pictures['boldwin'], pictures['ed']];
            if (!boldwin || !ed) throw new Error('no smith');
            /* Boldwin is named from the start, Ed only later: no part of one is in the other's picture */
            expect(boldwin.at[0] + boldwin.at[2]).toBeLessThanOrEqual(ed.at[0]);
        }
    });
});

/* The player's own disc, where its folders are named (.env.local.example). */
const DES_MAP = process.env.DES_MAP;
const DES_CHR = process.env.DES_CHR;
const DES_MENU = process.env.DES_MENU;
const onDisc = (folder: string, names: readonly string[]): InputFile[] => names.map(n => inputFile(n, fs.readFileSync(path.join(folder, n))));

describe.skipIf(!DES_MAP)('DES-30: the disc’s demons (DES_MAP)', () => {
    /* a world's demons are the characters its maps number from 800 */
    it('stand, as the model each is drawn from, in the part each is the demon of', () => {
        for (const [area, boss] of PART_DEMON) {
            const parts = readMsb(fs.readFileSync(path.join(DES_MAP ?? '', 'mapstudio', `${blockFile(area)}.msb`)));
            const demons = new Set(parts.filter(p => p.id >= 800 && p.id < 900).map(p => p.model));
            expect([...demons], boss).toContain(DEMON_PICTURES[boss].model);
        }
    });
});

describe.skipIf(!DES_CHR || !DES_MENU)('DES-30, DES-31: the disc’s pictures (DES_CHR, DES_MENU)', () => {
    it(
        'all build, each output one the core takes and mostly drawn on',
        () => {
            const inputs = [...onDisc(DES_CHR ?? '', models.map(modelFile)), ...onDisc(DES_MENU ?? '', [...screens.map(screenFile), SCREEN_FILE])];
            const outputs = PICTURE_ASSETS.flatMap(a => desExtractor().buildAsset(a.id, inputs)).map(image);
            /* each demon's twice, for its Ref page and the list of enemies, and the game's screen */
            expect(outputs).toHaveLength(drawnEntries().length + DES_BOSSES.length + Object.keys(FACE_PICTURES).length + 1);
            for (const o of outputs) expect(o.pixels.filter((v, i) => i % 4 === 3 && v === 255).length / (o.width * o.height), o.id).toBeGreaterThan(0.2);
        },
        DRAW_ALL_MS,
    );
    it('leave out no surface but the Dragon God’s, whose mouth wears another archive’s picture', () => {
        const lost = models.flatMap(m => {
            const files = listBnd(fs.readFileSync(path.join(DES_CHR ?? '', modelFile(m))));
            const bytes = (ending: string) => files.find(f => f.name.endsWith(ending))?.bytes ?? new Uint8Array();
            const textures = readTextures(bytes('.tpf'));
            return readModel(bytes('.flver')).surfaces.some(s => s.texture === undefined || !textures.has(s.texture)) ? [m] : [];
        });
        expect(lost).toEqual([DEMON_PICTURES['dragon-god'].model]);
    });
    it('meet where a loading screen’s two parts join', () => {
        for (const file of onDisc(DES_MENU ?? '', screens.map(screenFile))) {
            const sheet = readTextures(file.read(0, file.size)).get(file.name.replace('.tpf', ''));
            if (!sheet) throw new Error('no screen');
            const p = screenPart(sheet, 1000, 0, 60, 700);
            /* how far a column's green is from the one before it, on average: small at the join, and
             * well past this where the foot is read a row early */
            const step = (x: number) => Array.from({ length: p.height }, (_, y) => Math.abs((pixel(p, x, y)[1] ?? 0) - (pixel(p, x - 1, y)[1] ?? 0))).reduce((a, b) => a + b, 0) / p.height;
            expect(step(24), file.name).toBeLessThan(25);
        }
    });
});
