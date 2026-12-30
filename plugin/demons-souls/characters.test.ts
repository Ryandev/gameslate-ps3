import fs from 'node:fs';
import path from 'node:path';
import { GameStateSchema } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { CHARACTER, CHARACTERS_MOST, CUTSCENE_ROOT, CHARACTER_COUNT, CHARACTER_LIST, CHARACTER_PATH, CHARACTER_ROOT, TRANSFORM } from './addresses.js';
import { BOSS_AND_COPIES, PART_BOSSES } from './bosses.js';
import { ENEMY_RANGE, MEET_HEIGHT, MEET_RANGE } from './characters.js';
import { DES_ALL_GROUPS } from './evidence.js';
import { FAKE_DES, fakeDesGuest, fakeDesMemory, type FakeCharacter, type FakeDes } from './fixtures/fake-des.js';
import { desPack } from './pack.js';
import { DES_PEOPLE_HERE, personHere } from './people.js';
import { desSource, desState, readDesRaw } from './source.js';
import { blockFile } from './tools/assets.js';
import { readMsb } from './tools/files.js';

const NEXUS = 0x01000000;
const PALACE = 0x02000000;
const STONEFANG = 0x06000000;
const [PLAYER_X, PLAYER_Y, PLAYER_Z] = [3, 40, -7];
const FRIEND = 8;

/** A stand `east` metres from the player, and `up` above. */
const beside = (east: number, up = 0): [number, number, number, number] => [PLAYER_X + east, PLAYER_Y + up, PLAYER_Z, 0];
const boldwin = (c: FakeCharacter = {}): FakeCharacter => ({ entity: 694, team: FRIEND, stand: beside(2), ...c });

function decode(f: FakeDes, met: ReadonlySet<string> = new Set()) {
    const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ stand: beside(0), ...f })));
    if (!raw) throw new Error('no read');
    return GameStateSchema.parse(desState(raw, 1, undefined, met));
}

/** A game played on: each step's state from the one session. */
function played(...steps: FakeDes[]) {
    let now = fakeDesMemory(new Map());
    const session = desSource.createSession({ ...now, read: (at, length) => now.read(at, length) });
    return steps.map(f => {
        now = fakeDesMemory(fakeDesGuest({ area: NEXUS, stand: beside(0), ...f }));
        return session?.poll() ?? null;
    });
}

describe('DES-28: the enemies on the map', () => {
    it('shows each enemy in play where it stands and as it faces, under one plain word', () =>
        expect(decode({ area: PALACE, characters: [{ stand: [12.5, 41.25, -9.5, Math.PI / 2] }] }).enemies).toEqual([
            { id: 'enemy-0', label: 'Enemy', x: 12.5, y: 41.25, z: -9.5, headingDeg: expect.closeTo(270, 3), health: { left: 74, full: 74 } },
        ]));
    it('keeps each its own id, whoever else is there', () =>
        expect(decode({ characters: [{ hp: 0 }, {}, boldwin(), {}] }).enemies?.map(e => e.id)).toEqual(['enemy-1', 'enemy-3']));
    it.each<[string, FakeCharacter]>([
        ['one struck down', { hp: 0 }],
        ['one struck past nothing', { hp: -20 }],
        ['one not in play', { inPlay: 0 }],
        ['one half set up', { inPlay: 1 }],
        ['a thing that fires a trap', { hp: 1, hpMax: 1 }],
        ['a friend', { team: FRIEND }],
        ['a guardian or a thing of another side', { team: 7 }],
        ['one too far to meet next', { stand: beside(ENEMY_RANGE + 1) }],
        ['one of the next part, which has a map of its own', { part: 2 }],
        ['one too far to the north', { stand: [PLAYER_X, PLAYER_Y, PLAYER_Z + ENEMY_RANGE + 1, 0] }],
        ['one whose x is no number', { stand: [NaN, PLAYER_Y, PLAYER_Z, 0] }],
        ['one whose height is no number', { stand: [PLAYER_X, NaN, PLAYER_Z, 0] }],
        ['one whose z is no number', { stand: [PLAYER_X, PLAYER_Y, NaN, 0] }],
        ['one far below', { stand: beside(0, -ENEMY_RANGE - 1) }],
    ])('leaves out %s', (_, c) => expect(decode({ characters: [c, {}] }).enemies?.map(e => e.id)).toEqual(['enemy-1']));
    it('shows one whose turn is no number, without it', () =>
        expect(decode({ characters: [{ stand: [3, 41, -7, NaN] }] }).enemies).toEqual([{ id: 'enemy-0', label: 'Enemy', x: 3, y: 41, z: -7, health: { left: 74, full: 74 } }]));
    it('shows a weak one: only a thing has one health at most', () => expect(decode({ characters: [{ hp: 2, hpMax: 2 }] }).enemies).toHaveLength(1));
    it('says nothing of anyone while the part the player is in is not known', () => {
        const state = decode({ characters: [{}], pointers: [[FAKE_DES.BLOCK_SLOT, 0]] });
        expect(state.phase).toBe('in_stage');
        expect(state).not.toHaveProperty('enemies');
    });
    it('shows one a blow from death', () => expect(decode({ characters: [{ hp: 1 }] }).enemies).toHaveLength(1));
    it('shows one just near enough', () => expect(decode({ characters: [{ stand: beside(ENEMY_RANGE - 1) }] }).enemies).toHaveLength(1));
    it('says there is none where there is none', () => expect(decode({})).toMatchObject({ enemies: [], npcs: [] }));
    it('says nothing of anyone while a world loads', () => {
        const state = decode({ loading: true, characters: [{}] });
        expect(state.phase).toBe('loading');
        expect(state).not.toHaveProperty('enemies');
        expect(state).not.toHaveProperty('npcs');
    });
    it.each<[string, number, number]>([
        ['its list not made', FAKE_DES.CHARACTER_MANAGER + CHARACTER_LIST, 0],
        ['a hole in its list', FAKE_DES.CHARACTER_LIST_AT, 0],
    ])('reads a world with no player in it yet and %s as loading', (_, at, value) => {
        const player: [number, number] = [FAKE_DES.CHARACTER_MANAGER + CHARACTER_PATH[0], 0];
        const state = decode({ characters: [{}], pointers: [player, [at, value]] });
        expect(state.phase).toBe('loading');
        expect(state).not.toHaveProperty('enemies');
    });
    it('says nothing of anyone while the group is off', () => {
        const off = new Set([...DES_ALL_GROUPS].filter(g => g !== 'characters'));
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ characters: [{}] })), off);
        if (!raw) throw new Error('no read');
        expect(desState(raw, 1, off)).not.toHaveProperty('enemies');
    });
});

describe("DES-39: an enemy's health, and a boss's mark, on the Map", () => {
    const fights = (f: FakeDes, met?: ReadonlySet<string>) => decode({ area: PALACE, ...f }, met).enemies?.map(({ label, health, boss }) => ({ label, health, boss }));
    it('gives what each has left and its full health, as the game holds them', () =>
        expect(fights({ characters: [{ hp: 12, hpMax: 99 }, { hp: 0, hpMax: 74 }, { hp: 2000, hpMax: 1092 }, { hp: 1, hpMax: 2 }] })?.map(e => e.health)).toEqual([
            { left: 12, full: 99 },
            { left: 2000, full: 1092 },
            { left: 1, full: 2 },
        ]));
    it('marks a boss while it is hurt, and not while it waits behind its fog, named or not', () => {
        const phalanx = { entity: 800, hp: 74, hpMax: 74 };
        expect(fights({ characters: [phalanx] })).toEqual([{ label: 'Enemy', health: { left: 74, full: 74 }, boss: undefined }]);
        expect(fights({ characters: [{ ...phalanx, hp: 73 }] })).toEqual([{ label: 'Enemy', health: { left: 73, full: 74 }, boss: true }]);
        expect(fights({ characters: [phalanx] }, new Set(['met-phalanx']))).toEqual([{ label: 'Phalanx', health: { left: 74, full: 74 }, boss: undefined }]);
    });
    it.each<[string, number, FakeCharacter, boolean]>([
        ['Phalanx', PALACE, { entity: 800 }, true],
        ['one of the many about it', PALACE, {}, false],
        ["Phalanx's number in another world", STONEFANG, { entity: 800 }, false],
        ['the first Maneater', 0x04010000, { entity: 807, part: 1 }, true],
        ['the second', 0x04010000, { entity: 817, part: 1 }, true],
        ["the palace's last, which is never named", 0x02030000, { entity: 821, part: 3 }, true],
    ])('hurt, says whether %s is a boss', (_, area, c, boss) =>
        expect(fights({ area, characters: [{ ...c, hp: 5 }] })).toEqual([{ label: 'Enemy', health: { left: 5, full: 74 }, boss: boss ? true : undefined }]),
    );
    it("gives the Fool's Idol and its copies neither health nor mark, hurt or named: a bar under one would say it is the real one", () => {
        const characters = BOSS_AND_COPIES.map((entity, i) => ({ entity, hp: i === 0 ? 5 : 74 }));
        const nothing = { label: 'Enemy', health: undefined, boss: undefined };
        expect(fights({ area: 0x04000000, characters }, new Set(['met-fools-idol']))).toEqual(BOSS_AND_COPIES.map(() => nothing));
        /* the same numbers in the world's next part are others */
        expect(fights({ area: 0x04010000, characters: [{ entity: 812, part: 1 }] })?.[0]?.health).toEqual({ left: 74, full: 74 });
    });
});

describe('DES-27: the people on the map', () => {
    it('names no one not met: neither on the map, nor as an enemy, nor to the AI', () => {
        const state = decode({ area: NEXUS, characters: [boldwin(), { entity: 628, stand: beside(5) }] });
        expect(state.npcs).toEqual([]);
        const palace = decode({ area: PALACE, characters: [{ entity: 628, stand: beside(5) }] });
        /* Miralda, whose side is the enemies' */
        expect(palace).toMatchObject({ npcs: [], enemies: [] });
        expect(JSON.stringify([state, palace, desPack.describeState?.(state), desPack.describeState?.(palace)])).not.toMatch(/Boldwin|Miralda/);
    });
    it('shows someone once the player has come near, and from then on', () => {
        const [near, away] = played({ characters: [boldwin()] }, { characters: [boldwin({ stand: beside(30) })] });
        expect(near?.npcs).toEqual([{ id: 'person-694', label: 'Blacksmith Boldwin', x: PLAYER_X + 2, y: PLAYER_Y, z: PLAYER_Z, headingDeg: 180 }]);
        expect(away?.npcs).toMatchObject([{ label: 'Blacksmith Boldwin', x: PLAYER_X + 30 }]);
    });
    it('shows someone met only on the map of the part they are in', () => {
        const merchant = { entity: 623, team: FRIEND, part: 0, stand: beside(4) };
        const [there, next] = played({ area: PALACE, characters: [merchant] }, { area: PALACE, block: PALACE + 0x10000, characters: [merchant] });
        expect(there?.npcs).toMatchObject([{ id: 'person-623' }]);
        expect(next).toMatchObject({ locationId: 'boletarian-palace-2', npcs: [] });
    });
    it.each<[string, FakeCharacter, boolean]>([
        ['just near enough', { stand: beside(MEET_RANGE - 0.5) }, true],
        ['too far', { stand: beside(MEET_RANGE + 0.5) }, false],
        ['too far to the south', { stand: [PLAYER_X, PLAYER_Y, PLAYER_Z - MEET_RANGE - 0.5, 0] }, false],
        ['a floor down', { stand: beside(1, -MEET_HEIGHT - 0.5) }, false],
        ['a floor up', { stand: beside(1, MEET_HEIGHT + 0.5) }, false],
        ['a step down', { stand: beside(1, 0.5 - MEET_HEIGHT) }, true],
        ['dead', { hp: 0 }, false],
        ['not there', { inPlay: 0 }, false],
    ])('meets someone %s: %o, %s', (_, c, meets) => expect(played({ characters: [boldwin(c)] })[0]?.npcs).toHaveLength(meets ? 1 : 0));
    it.each<[string, [number, number, number, number]]>([
        ['x', [NaN, 40, -7, 0]],
        ['height', [3, NaN, -7, 0]],
        ['z', [3, 40, NaN, 0]],
    ])('leaves out someone met whose %s is no number, and keeps the rest of the state', (_, stand) => {
        const lost = decode({ area: NEXUS, characters: [boldwin({ stand }), { entity: 687, team: FRIEND }] }, new Set(['boldwin', 'thomas']));
        expect(lost.npcs?.map(p => p.id)).toEqual(['person-687']);
    });
    it('meets no one while a world loads', () => {
        const [, after] = played(
            { characters: [boldwin()], pointers: [[CUTSCENE_ROOT, 0]] },
            { characters: [boldwin({ stand: beside(30) })] },
        );
        expect(after?.npcs).toEqual([]);
    });
    it.each<[string, FakeCharacter]>([
        ['killed', { hp: 0 }],
        ['gone', { inPlay: 0 }],
    ])('drops someone met once they are %s', (_, c) => {
        const [met, after] = played({ characters: [boldwin()] }, { characters: [boldwin(c)] });
        expect(met?.npcs).toHaveLength(1);
        expect(after).toMatchObject({ npcs: [], enemies: [] });
    });
    it('knows someone met in one world when they turn up in another, and calls them by name once hostile', () => {
        const ostrava = (entity: number, east: number, team = FRIEND): FakeCharacter => ({ entity, team, stand: beside(east) });
        const [, nexus, hostile] = played(
            { area: PALACE, characters: [ostrava(624, 3)] },
            { characters: [ostrava(688, 25)] },
            { characters: [ostrava(688, 25, 9)] },
        );
        expect(nexus?.npcs).toMatchObject([{ id: 'person-688', label: 'Ostrava of Boletaria' }]);
        expect(hostile?.npcs).toMatchObject([{ label: 'Ostrava of Boletaria' }]);
    });
    it.each<[string, FakeDes]>([
        ['the title', { area: 0xffffffff }],
        ['a restart', { pointers: [[0x019ad72c, 0]] }],
    ])('forgets who was met at %s, where another save may be loaded', (_, between) => {
        const far = { characters: [boldwin({ stand: beside(30) })] };
        const states = played({ characters: [boldwin()] }, far, between, far);
        expect(states[1]?.npcs).toHaveLength(1);
        expect(states[3]?.npcs).toEqual([]);
    });
    it('keeps who was met through a load', () => {
        const states = played({ characters: [boldwin()] }, { loading: true }, { characters: [boldwin({ stand: beside(30) })] });
        expect(states[2]?.npcs).toHaveLength(1);
    });
    it('tells people apart by the world: an id is a part’s own', () => {
        expect(personHere(1, 660)).toBeUndefined();
        expect(personHere(STONEFANG >>> 24, 660)).toEqual({ id: 'ed', name: 'Blacksmith Ed' });
    });
    it("calls the manual's people as the manual does", () => {
        const manual = (desPack.catalogue.reference ?? []).find(s => s.id === 'people')?.entries.map(e => e.title) ?? [];
        expect(manual).toHaveLength(14);
        const here = Object.entries(DES_PEOPLE_HERE).flatMap(([world, who]) => Object.keys(who).map(id => personHere(Number(world), Number(id))?.name));
        expect(here).toEqual(expect.arrayContaining(manual));
    });
});

describe('DES-28: a list that leads nowhere', () => {
    const others = { characters: [{ hp: 5 }, {}] };
    it('reads again when the game drops a character while its list is read', () => {
        const guest = fakeDesGuest(others);
        const after = fakeDesGuest({ characters: [{ hp: 5 }] });
        let memory = fakeDesMemory(guest);
        const hole = fakeDesMemory(fakeDesGuest({ ...others, pointers: [[FAKE_DES.CHARACTER_LIST_AT + 4, 0]] }));
        const raw = readDesRaw({
            ...memory,
            read: (at, length) => {
                /* the count is read, then the list with a hole in it, then all is as the game leaves it */
                if (Number(at) !== FAKE_DES.CHARACTER_LIST_AT) return memory.read(at, length);
                memory = fakeDesMemory(after);
                return hole.read(at, length);
            },
        });
        /* the second try's list is read through the hole too, but its count has room for the first alone */
        expect(raw?.kind === 'play' && raw.characters).toMatchObject([{ index: 0, hp: 5 }]);
    });
    it('reads each word where the runs desb01 to desb05 found it, not where addresses.ts says', () => {
        const at = 0x30f00000;
        const float = (n: number) => new DataView(new Float32Array([n]).buffer).getUint32(0, true);
        const guest: FakeDes = {
            area: PALACE,
            pointers: [
                [FAKE_DES.CHARACTER_MANAGER + 0x0c, at],
                [FAKE_DES.CHARACTER_MANAGER + 0x14, 2],
                [at, at + 0x1000],
                [at + 4, at + 0x2000],
                ...[0x1000, 0x2000].flatMap((c, i): Array<[number, number]> => [
                    ...Array.from({ length: 0x3cc / 4 }, (_, w): [number, number] => [at + c + w * 4, 9]),
                    [at + c + 0x08, 2],
                    [at + c + 0x20, at + c + 0x400],
                    [at + c + 0x410, at + c + 0x800],
                    ...Array.from({ length: 7 }, (_, w): [number, number] => [at + c + 0x800 + w * 4, 0]),
                    [at + c + 0x814, float(40)],
                    [at + c + 0x54, 0],
                    [at + c + 0x5c, 200010 + i],
                    [at + c + 0x6c, i === 0 ? 6 : 8],
                    [at + c + 0x320, i === 0 ? 0xffffffff : 623],
                    [at + c + 0x3c4, 1],
                    [at + c + 0x3c8, 74],
                ]),
            ],
        };
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest(guest)));
        expect(raw?.kind === 'play' && raw.characters).toMatchObject([{ param: 200010, hp: 1, hpMax: 74 }, { param: 200011, hp: 1, hpMax: 74 }]);
        const state = decode(guest, new Set(['dregling-merchant']));
        expect(state).toMatchObject({ enemies: [{ id: 'enemy-0', y: 40 }], npcs: [{ id: 'person-623', y: 40 }] });
    });
    /* every word a character is reached by, blocked one at a time, the second's: the first alone never passes for all */
    const second = FAKE_DES.OTHERS_AT + FAKE_DES.OTHERS_STRIDE;
    it.each([
        ['the root', CHARACTER_ROOT],
        ['the list', FAKE_DES.CHARACTER_MANAGER + CHARACTER_LIST],
        ['the count', FAKE_DES.CHARACTER_MANAGER + CHARACTER_COUNT],
        ['a pointer in it', FAKE_DES.CHARACTER_LIST_AT + 4],
        ['whether one is in play', second + CHARACTER.inPlay],
        ['its movement', second + CHARACTER.movement],
        ['its part', second + CHARACTER.part],
        ['its side', second + CHARACTER.team],
        ['its kind', second + CHARACTER.param],
        ['its id', second + CHARACTER.entity],
        ['its health', second + CHARACTER.hp],
        ['its health at most', second + CHARACTER.hpMax],
        ['its transform', second + FAKE_DES.OTHERS_MOVEMENT + CHARACTER_PATH[2]],
        ['its place', second + FAKE_DES.OTHERS_TRANSFORM + TRANSFORM.x],
    ])('takes %s not mapped yet for a stale map, never for fewer enemies', (_, at) => {
        const guest = fakeDesGuest(others);
        const now = new Map([...guest].filter(([a]) => a < at || a >= at + 4));
        const memory = fakeDesMemory(now, guest);
        const raw = readDesRaw(memory);
        if (!raw) throw new Error('no read');
        expect(memory.refreshes).toBe(1);
        expect(desState(raw, 1).enemies).toHaveLength(2);
        expect(() => readDesRaw(fakeDesMemory(now))).toThrow(/is unmapped after refreshing/);
    });
    it.each<[string, number, number]>([
        ['more than a world holds', FAKE_DES.CHARACTER_MANAGER + CHARACTER_COUNT, CHARACTERS_MOST + 1],
        ['a list that is none', FAKE_DES.CHARACTER_MANAGER + CHARACTER_LIST, 0],
        ['an empty pointer in it', FAKE_DES.CHARACTER_LIST_AT + 4, 0],
        ['a movement that is none', second + CHARACTER.movement, 1],
        ['a transform that is none', second + FAKE_DES.OTHERS_MOVEMENT + CHARACTER_PATH[2], 1],
    ])('refuses %s', (_, at, value) => expect(() => decode({ ...others, pointers: [[at, value]] })).toThrow(/the world's characters at .* can't be right/));
});

/*
 * people.ts copies entity ids from the disc's map files (data-licensing.md: checked against the player's own). Who
 * each id is was read from the character table's row names by hand, and isn't checked here.
 * Set DES_MAP to the disc's PS3_GAME/USRDIR/map folder, or a copy of its mapstudio folder, to run it.
 */
const MAP = process.env.DES_MAP;
const PART_CHARACTER = 2;
/* the ids the map files keep for people, but for Stonefang Tunnel's 664: a miner, by the character table */
const PEOPLE_IDS = { from: 610, to: 699, miner: 664 };

/* the Tutorial (8) too, which has none */
const WORLDS = [1, 2, 3, 4, 5, 6, 8];

describe.runIf(MAP)('DES-27: the people against the disc', () => {
    it.each(WORLDS)('world %s: lists each person its map files place once, and no one else', world => {
        const who = DES_PEOPLE_HERE[world] ?? {};
        const folder = path.join(MAP ?? '', 'mapstudio');
        const files = fs.readdirSync(folder).filter(f => new RegExp(`^m0${world}_0\\d_00_00\\.msb$`).test(f));
        expect(files.length).toBeGreaterThan(0);
        const placed = files.flatMap(f =>
            readMsb(fs.readFileSync(path.join(folder, f)))
                .filter(p => p.type === PART_CHARACTER && p.id >= PEOPLE_IDS.from && p.id <= PEOPLE_IDS.to && p.id !== PEOPLE_IDS.miner)
                .map(p => p.id),
        );
        expect(placed.sort((a, b) => a - b)).toEqual(Object.keys(who).map(Number).sort((a, b) => a - b));
    });
});

describe.runIf(MAP)('DES-39: the bosses against the disc', () => {
    it.each([...PART_BOSSES].map(([area, ids]) => [blockFile(area), ids] as const))('%s places each of its bosses once', (file, ids) => {
        const placed = readMsb(fs.readFileSync(path.join(MAP ?? '', 'mapstudio', `${file}.msb`))).filter(p => p.type === PART_CHARACTER);
        for (const id of ids) expect(placed.filter(p => p.id === id)).toHaveLength(1);
    });
    it("places the Fool's Idol and its copies as one model, and no more of them than listed", () => {
        const placed = readMsb(fs.readFileSync(path.join(MAP ?? '', 'mapstudio', `${blockFile(0x04000000)}.msb`))).filter(p => p.type === PART_CHARACTER);
        const model = placed.find(p => p.id === BOSS_AND_COPIES[0])?.model;
        expect(model).toBeDefined();
        expect(placed.filter(p => p.model === model).map(p => p.id).sort()).toEqual([...BOSS_AND_COPIES]);
    });
});
