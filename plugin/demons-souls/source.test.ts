import { GameStateSchema } from '@mabelguide/sdk';
import { describe, expect, it, vi } from 'vitest';
import {
    ARMOUR_SLOTS,
    BLOCK_AREA,
    BLOCK_TOC,
    BLOCK_TOC_SLOT,
    CATEGORY,
    CHARACTER_PATH,
    CHARACTER_ROOT,
    CUTSCENE_ROOT,
    CUTSCENE_SLOTS,
    DEMON_FLAG,
    EMPTY_HAND,
    EQUIP,
    FLAGS_AREA,
    FLAGS_BYTES,
    FLAGS_TOC,
    FLAGS_TOC_SLOT,
    INVENTORY_RECORDS,
    NO_ITEM,
    PGD_ROOT,
    TENDENCY,
    TENDENCY_OFFSET,
    TRANSFORM,
    WEAPON_SLOTS,
} from './addresses.js';
import { DES_AMMO, DES_ARMOUR, DES_CONSUMABLES, DES_MATERIALS, DES_WEAPONS } from './gear.js';
import { DES_KEYS, DES_RINGS } from './items.js';
import { DES_ALL_GROUPS, DES_EVIDENCE_GROUPS, DES_TRACKED, type DesEvidenceGroup } from './evidence.js';
import { RINGS_WORN, wornState } from './worn.js';
import { eventFlagSet } from './fights.js';
import { FAKE_DES, fakeDesGuest, fakeDesMemory, type FakeDes } from './fixtures/fake-des.js';
import {
    DES_EU_BUILD,
    DES_NAMED,
    DES_STATS,
    countCounter,
    desSource,
    desState,
    readDesRaw,
    TENDENCY_WORLDS,
    tendencyLevel,
} from './source.js';

/* what's in the slots: the counters worn.ts gives them, without their prefix */
const wornSlots = (state: { counters?: Record<string, number> | undefined }) =>
    Object.fromEntries(Object.entries(state.counters ?? {}).flatMap(([k, id]) => (k.startsWith('worn-') ? [[k.slice(5), id]] : [])));
const readFlags = (state: { flags: Record<string, boolean> }) => Object.keys(state.flags).filter(k => k.endsWith('-read')).sort();

/* not a budget: these tests build a whole save, seconds each in a loaded check */
vi.setConfig({ testTimeout: 60_000 });

function decode(f: FakeDes = {}, tracked: ReadonlySet<DesEvidenceGroup> = DES_ALL_GROUPS) {
    const raw = readDesRaw(fakeDesMemory(fakeDesGuest(f)), tracked);
    if (!raw) throw new Error('no read');
    const state = desState(raw, 1, tracked);
    GameStateSchema.parse(state);
    return state;
}

describe('DES-01: phase', () => {
    it('reads the title, its menus and the profile list (no area) as the title, at Menus', () => {
        const state = decode({ area: 0xffffffff });
        expect(state).toMatchObject({ phase: 'title', locationId: 'menus', position: null });
        expect(state.counters).toBeUndefined();
    });
    it('reads a loaded area as play', () =>
        expect(decode({ area: 0x01000000 }).phase).toBe('in_stage'));
    it('reads the title while the game data is not set up yet', () => {
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ area: 0xffffffff, pointers: [[PGD_ROOT, 0]] })));
        expect(raw).toEqual({ kind: 'title' });
    });
    it.each<[DesEvidenceGroup, DesEvidenceGroup]>([['gear', 'inventory'], ['inventory', 'gear']])(
        'with only %s read, says at the title that nothing is carried and leaves the items of %s unread',
        only => {
            const state = decode({ area: 0xffffffff }, new Set([only]));
            expect(state.inventory).toEqual([]);
            expect(state.inventoryUnread?.length).toBeGreaterThan(0);
            const unread = state.inventoryUnread ?? [];
            expect(unread.includes(DES_RINGS[0]?.[1] ?? '')).toBe(only === 'gear');
        },
    );
});

describe('DES-09: the equipment slots', () => {
    it('refuses a list with a slot missing, which would read as an empty one', () => {
        expect(() => wornState(RINGS_WORN, { weapons: [], armour: [], rings: [113] })).toThrow('1 ids for 2 slots');
    });
});

describe('DES-15: cutscenes and loads', () => {
    it.each([0, 1, 2, 3])('reads a cutscene in slot %s', cutsceneSlot =>
        expect(decode({ cutsceneSlot }).phase).toBe('cutscene'));
    it('reads play with no slot set, whatever lies between the slots', () => expect(decode().phase).toBe('in_stage'));
    it('reads a load while the character and the cutscene player are gone, the rest still read, without asking for the mappings', () => {
        const memory = fakeDesMemory(fakeDesGuest({ loading: true, souls: 77 }));
        const raw = readDesRaw(memory);
        if (!raw) throw new Error('no read');
        expect(desState(raw, 1)).toMatchObject({ phase: 'loading', position: null, counters: { souls: 77 } });
        expect(memory.refreshes).toBe(0);
    });
    it.each([CHARACTER_ROOT, CUTSCENE_ROOT])('reads a load with only the pointer at %s cleared', at =>
        expect(decode({ pointers: [[at, 0]] })).toMatchObject({ phase: 'loading', position: null }));
    /* the game changes memory between two reads of one poll: `change` runs after the nth read of `at` */
    const changing = (at: number, change: (mem: Map<number, number>) => void) => {
        const guest = fakeDesGuest();
        const memory = fakeDesMemory(guest);
        let next = memory;
        let done = false;
        return {
            ...memory,
            read: (address: bigint, length: number) => {
                const bytes = next.read(address, length);
                if (!done && Number(address) === at) {
                    done = true;
                    change(guest);
                    next = fakeDesMemory(guest);
                }
                return bytes;
            },
        };
    };
    const word = (mem: Map<number, number>, at: number, value: number) =>
        [24, 16, 8, 0].forEach((shift, i) => mem.set(at + i, (value >>> shift) & 0xff));
    it('reads a load when the character is freed while its chain is read', () => {
        const memory = changing(CHARACTER_ROOT, mem => {
            word(mem, CHARACTER_ROOT, 0);
            word(mem, FAKE_DES.CHARACTER_AT + CHARACTER_PATH[1], 1);
        });
        const raw = readDesRaw(memory);
        if (!raw) throw new Error('no read');
        expect(desState(raw, 1)).toMatchObject({ phase: 'loading', position: null, counters: { souls: 4321 } });
    });
    it('reads a load when the area changes under the poll, never the next place under the old name', () => {
        const memory = changing(CUTSCENE_ROOT, mem => word(mem, FAKE_DES.FLAGS + FLAGS_AREA, 0x04000000));
        const raw = readDesRaw(memory);
        if (!raw) throw new Error('no read');
        expect(desState(raw, 1)).toMatchObject({ phase: 'loading', position: null, locationId: 'boletarian-palace-2' });
    });
    it('throws when the character chain leads nowhere twice', () =>
        expect(() => decode({ pointers: [[FAKE_DES.CHARACTER_AT + CHARACTER_PATH[1], 1]] })).toThrow(
            /the character at .* is 0x1, outside the guest/,
        ));
    it('reads both as play while the group is off', () => {
        const off = new Set(DES_EVIDENCE_GROUPS.filter(g => g !== 'scenes'));
        expect(decode({ cutsceneSlot: 1 }, off).phase).toBe('in_stage');
        expect(decode({ loading: true }, off).phase).toBe('in_stage');
    });
    it('reads a load, not a cutscene, with no character while a slot is set', () =>
        expect(decode({ cutsceneSlot: 0, pointers: [[CHARACTER_ROOT, 0]] }).phase).toBe('loading'));
    /* every word the character, the cutscene and the tendencies are reached by, blocked one at a time */
    it.each([
        ['the character root', CHARACTER_ROOT],
        ['the character', FAKE_DES.CHARACTER_MANAGER + CHARACTER_PATH[0]],
        ['its movement', FAKE_DES.CHARACTER_AT + CHARACTER_PATH[1]],
        ['its transform', FAKE_DES.MOVEMENT_AT + CHARACTER_PATH[2]],
        ['the place', FAKE_DES.TRANSFORM_AT + TRANSFORM.x],
        ['the cutscene player', CUTSCENE_ROOT],
        ['the slots', FAKE_DES.CUTSCENE_AT + CUTSCENE_SLOTS[0]],
        ['the tendencies', FAKE_DES.PGD_HOLDER + TENDENCY_OFFSET],
        ['the tendency block', FAKE_DES.TENDENCY_AT + TENDENCY.character],
        ["the block's table", BLOCK_TOC],
        ["the block's slot", FAKE_DES.BLOCK_TABLE + BLOCK_TOC_SLOT],
        ["the block's holder", FAKE_DES.BLOCK_SLOT],
        ['the block', FAKE_DES.BLOCK_HOLDER + BLOCK_AREA],
    ])('takes %s not mapped yet for a stale map, never a load or a value missing', (_, at) => {
        const guest = fakeDesGuest({ area: 0x02000000, block: 0x02020000 });
        const now = new Map([...guest].filter(([a]) => a < at || a >= at + 4));
        const memory = fakeDesMemory(now, guest);
        const raw = readDesRaw(memory, DES_ALL_GROUPS);
        if (!raw) throw new Error('no read');
        expect(memory.refreshes).toBe(1);
        expect(desState(raw, 1, DES_ALL_GROUPS)).toMatchObject({
            phase: 'in_stage',
            locationId: 'boletarian-palace-3',
            position: { x: 3 },
            counters: { characterTendency: 0 },
        });
        expect(() => readDesRaw(fakeDesMemory(now), DES_ALL_GROUPS)).toThrow(/is unmapped after refreshing/);
    });
});

describe('DES-16: where the player stands', () => {
    it('gives x, y and z as the game holds them', () =>
        expect(decode({ stand: [12.5, 300.25, -88.75, 0] }).position).toMatchObject({ x: 12.5, y: 300.25, z: -88.75 }));
    /* z is up the map and x to the right: a turn of 0 faces down it, and a quarter turn on faces -x */
    it.each([
        [0, 180],
        [Math.PI / 2, 270],
        [-Math.PI / 2, 90],
        [Math.PI, 0],
        [-Math.PI, 0],
    ])('a turn of %s radians is a bearing of %s', (yaw, bearing) => {
        const heading = decode({ stand: [0, 0, 0, yaw] }).position?.headingDeg ?? NaN;
        /* either side of north is the same way */
        expect(Math.abs(((heading - bearing + 540) % 360) - 180)).toBeLessThan(0.001);
        expect(heading).toBeGreaterThanOrEqual(0);
        expect(heading).toBeLessThan(360);
    });
    it('is there exactly while its own group is on', () => {
        expect(decode({}, new Set(DES_EVIDENCE_GROUPS.filter(g => g !== 'position'))).position).toBeNull();
        expect(decode({}, new Set(['position'])).position).toMatchObject({ x: 3, y: 40, z: -7 });
    });
    it('is none in a load with only its own group on', () =>
        expect(decode({ pointers: [[CUTSCENE_ROOT, 0]] }, new Set(['position'])).position).toBeNull());
});

describe('DES-17: tendency', () => {
    /* the bands' edges, as the game's own table has them */
    it.each([
        [200, 2], [180, 2], [179, 1], [50, 1], [49, 0], [0, 0], [-49, 0], [-50, -1], [-179, -1], [-180, -2], [-200, -2],
    ])('a value of %s is level %s', (value, level) => expect(tendencyLevel(value)).toBe(level));
    it('leaves a value that is no number out, it alone, never as Pure Black', () => {
        const state = decode({ souls: 77, eventFlags: [DEMON_FLAG.phalanx], tendency: [0, [0, 200, NaN, 0, 0, 0, 0]] });
        expect(state.counters).toMatchObject({ souls: 77, palaceTendency: 2, latriaTendency: 0 });
        expect(state.counters).not.toHaveProperty('shrineTendency');
    });
    it('names all five worlds from the start, with no demon beaten, as the game’s own page does (run des28)', () => {
        const read = decode({ eventFlags: [], tendency: [0, [0, 200, 200, 200, 200, 200, 200]] }).counters ?? {};
        expect(Object.keys(read).filter(k => /^(palace|stonefang|latria|shrine|valley)Tendency$/.test(k)).sort()).toEqual(TENDENCY_WORLDS.map(w => w.counter).sort());
    });
    it.each([0x01000000, 0x02000000, 0x05000000, 0x08000000])('in area %s reads each world the game’s page draws, each its own', area =>
        expect(decode({ area, tendency: [-120, [55, 200, 120, 0, -120, -200, 55]] }).counters).toMatchObject({
            characterTendency: -1,
            palaceTendency: 2,
            shrineTendency: 1,
            latriaTendency: 0,
            valleyTendency: -1,
            stonefangTendency: -2,
        }));
    it('leaves the rest of the state standing while the tendencies are not set up', () => {
        const state = decode({ souls: 77, eventFlags: [DEMON_FLAG.phalanx], pointers: [[FAKE_DES.PGD_HOLDER + TENDENCY_OFFSET, 0]] });
        expect(state).toMatchObject({ phase: 'in_stage', counters: { souls: 77 } });
        expect(state.counters).not.toHaveProperty('characterTendency');
        expect(state.counters).not.toHaveProperty('valleyTendency');
    });
    it('does not follow its pointer while both groups are off', () =>
        expect(decode({ pointers: [[FAKE_DES.PGD_HOLDER + TENDENCY_OFFSET, 1]] }, new Set(['souls'])).phase).toBe('in_stage'));
    it('is left out for the character until a run shows the game changing it', () => {
        expect(DES_TRACKED.has('character-tendency')).toBe(false);
        expect(decode({}, DES_TRACKED).counters).not.toHaveProperty('characterTendency');
    });
});

describe('DES-02: place', () => {
    it.each([
        [0x01000000, 'the-nexus'],
        [0x08000000, 'tutorial-1'],
        [0x08010000, 'tutorial-2'],
        [0x08020000, 'tutorial-3'],
        [0x02000000, 'boletarian-palace-1'],
        [0x02010000, 'boletarian-palace-2'],
        [0x02020000, 'boletarian-palace-3'],
        [0x02030000, 'boletarian-palace-4'],
        /* this world's blocks count from 1 on the disc, the others' from 0 */
        [0x03010000, 'shrine-of-storms-1'],
        [0x03020000, 'shrine-of-storms-2'],
        [0x03030000, 'shrine-of-storms-3'],
        [0x04000000, 'tower-of-latria-1'],
        [0x04010000, 'tower-of-latria-2'],
        [0x04020000, 'tower-of-latria-3'],
        [0x05000000, 'valley-of-defilement-1'],
        [0x05010000, 'valley-of-defilement-2'],
        [0x05020000, 'valley-of-defilement-3'],
        [0x06000000, 'stonefang-tunnel-1'],
        [0x06010000, 'stonefang-tunnel-2'],
        [0x06020000, 'stonefang-tunnel-3'],
        /* blocks the disc doesn't have, a world the game never names, and words that are no area */
        [0x03000000, 'elsewhere'],
        [0x02040000, 'elsewhere'],
        [0x07000000, 'elsewhere'],
        [0x01000001, 'elsewhere'],
        [0x00000000, 'elsewhere'],
    ])('area %s is %s', (area, id) => expect(decode({ area }).locationId).toBe(id));

    it('is the block the player walked on into, not the one the world was loaded at', () =>
        expect(decode({ area: 0x04020000, block: 0x04010000 }).locationId).toBe('tower-of-latria-2'));
    it.each([
        ['none yet', 0xffffffff],
        ['of another world, a load on its way', 0x01000000],
    ])('is the area loaded while the block is %s', (_, block) =>
        expect(decode({ area: 0x04020000, block }).locationId).toBe('tower-of-latria-3'));
    it.each([
        ['the table', BLOCK_TOC],
        ['the slot', FAKE_DES.BLOCK_TABLE + BLOCK_TOC_SLOT],
        ['the holder', FAKE_DES.BLOCK_SLOT],
    ])('is the area loaded while %s is not set yet', (_, at) =>
        expect(decode({ block: 0x02020000, pointers: [[at, 0]] }).locationId).toBe('boletarian-palace-2'));
    it('stays the block last read through a load, until the area loaded changes', () => {
        let guest = fakeDesGuest({ area: 0x04020000, block: 0x04010000 });
        const none = fakeDesMemory(guest);
        const session = desSource.createSession({ ...none, read: (at, length) => fakeDesMemory(guest).read(at, length) });
        const place = () => session?.poll()?.locationId;
        expect(place()).toBe('tower-of-latria-2');
        guest = fakeDesGuest({ area: 0x04020000, block: 0xffffffff, loading: true });
        expect([place(), place()]).toEqual(['tower-of-latria-2', 'tower-of-latria-2']);
        guest = fakeDesGuest({ area: 0xffffffff });
        expect(place()).toBe('menus');
        /* another save, loaded at the same area: not the last one's block */
        guest = fakeDesGuest({ area: 0x04020000, block: 0xffffffff });
        expect(place()).toBe('tower-of-latria-3');
        guest = fakeDesGuest({ area: 0x04020000, block: 0x04010000 });
        expect(place()).toBe('tower-of-latria-2');
        /* the game started again */
        guest = fakeDesGuest({ pointers: [[FLAGS_TOC, 0]] });
        expect(place()).toBeUndefined();
        guest = fakeDesGuest({ area: 0x04020000, block: 0xffffffff });
        expect(place()).toBe('tower-of-latria-3');
        guest = fakeDesGuest({ area: 0x04020000, block: 0x04010000 });
        expect(place()).toBe('tower-of-latria-2');
        guest = fakeDesGuest({ area: 0x04000000, block: 0xffffffff });
        expect(place()).toBe('tower-of-latria-1');
        guest = fakeDesGuest({ area: 0x04020000, block: 0xffffffff });
        expect(place()).toBe('tower-of-latria-3');
    });
    it('refuses a block whose page stays missing', () => {
        const guest = fakeDesGuest();
        for (let i = 0; i < 4; i++) guest.delete(FAKE_DES.BLOCK_HOLDER + BLOCK_AREA + i);
        expect(() => readDesRaw(fakeDesMemory(guest))).toThrow(/block word/);
    });
});

describe('counters', () => {
    it('reads souls, the pools and the stats, and the soul level from the stats', () =>
        expect(
            decode({
                souls: 12345,
                hp: [480, 520],
                mp: [30, 44],
                stamina: [70, 102],
                stats: [15, 11, 13, 14, 12, 9, 10, 11],
                eventFlags: [DEMON_FLAG.phalanx],
            }).counters,
        ).toEqual({
            souls: 12345,
            hp: 480,
            hpMax: 520,
            mp: 30,
            mpMax: 44,
            stamina: 70,
            staminaMax: 102,
            vitality: 15,
            intelligence: 11,
            endurance: 13,
            strength: 14,
            dexterity: 12,
            magic: 9,
            faith: 10,
            luck: 11,
            /* 95 - 80 */
            soulLevel: 15,
            /* level 16's, which the souls held pay for */
            expStep: 1660,
            expToNext: 0,
            characterTendency: 0,
            ...Object.fromEntries(TENDENCY_WORLDS.map(w => [w.counter, 0])),
        }));

    it.each([
        ['none held', { souls: 0 }, 1660],
        ['some held', { souls: 1000 }, 660],
        ['one short', { souls: 1659 }, 1],
        ['just enough', { souls: 1660 }, 0],
        ['more than enough', { souls: 1661 }, 0],
    ])('DES-38: with %s, says how many more souls the next level needs, never below 0', (_, f, left) =>
        expect(decode({ ...f, eventFlags: [DEMON_FLAG.phalanx] }).counters).toMatchObject({ expStep: 1660, expToNext: left }));

    it('DES-48: calls no level ready before Phalanx is beaten, or while the demons are unread, and still counts what is short', () => {
        const without = new Set([...DES_EVIDENCE_GROUPS].filter(g => g !== 'demons'));
        const others = Object.values(DEMON_FLAG).filter(f => f !== DEMON_FLAG.phalanx);
        for (const { counters } of [decode({ souls: 1660 }), decode({ souls: 1660, eventFlags: others }), decode({ souls: 1660, eventFlags: [DEMON_FLAG.phalanx] }, without)]) {
            expect(counters).toMatchObject({ souls: 1660, expStep: 1660 });
            expect(Object.keys(counters ?? {})).not.toContain('expToNext');
        }
        expect(decode({ souls: 1659 }).counters).toMatchObject({ expToNext: 1 });
    });

    it('DES-48: has none to go and no cost once every stat is at its most, which reads as the top level, the rest still read', () => {
        const { counters } = decode({ souls: 12345, stats: [99, 99, 99, 99, 99, 99, 99, 99] });
        expect(counters).toMatchObject({ soulLevel: 712, souls: 12345, expToNext: 0 });
        expect(Object.keys(counters ?? {})).not.toContain('expStep');
    });

    /* a hacked save's values, past what play allows: shown as the game holds them */
    it.each([
        [{ souls: 1_000_000_000 }, { souls: 1_000_000_000 }],
        [{ souls: -1 }, { souls: -1 }],
        [{ hp: [600, 520] as const }, { hp: 600, hpMax: 520 }],
        [{ hp: [-1, 520] as const }, { hp: -1, hpMax: 520 }],
        [{ hp: [0, 0] as const }, { hp: 0, hpMax: 0 }],
        [{ hp: [250_000, 250_000] as const }, { hp: 250_000, hpMax: 250_000 }],
        [{ mp: [1, 100_000] as const }, { mp: 1, mpMax: 100_000 }],
        [{ stamina: [-96, 95] as const }, { stamina: -96, staminaMax: 95 }],
        [{ stamina: [96, 95] as const }, { stamina: 96, staminaMax: 95 }],
        [{ stats: [0, 11, 13, 14, 12, 9, 10, 11] as const }, { vitality: 0, soulLevel: 0 }],
        [{ stats: [15, 11, 13, 14, 12, 9, 10, 1200] as const }, { luck: 1200, soulLevel: 1204 }],
        [{ stats: [10, 10, 10, 10, 10, 10, 10, 10] as const }, { soulLevel: 0 }],
        [{ stats: [1, 1, 1, 1, 1, 1, 1, 1] as const }, { vitality: 1, soulLevel: -72 }],
    ])('DES-05: shows %o as the game holds it, with the rest of the state', (f, expected) => {
        const state = decode(f);
        expect(state).not.toBeNull();
        expect(state).toMatchObject({ phase: 'in_stage', locationId: 'boletarian-palace-2' });
        expect(state.counters).toMatchObject(expected);
    });

    it.each([
        [{ souls: 999_999_999 }, 'souls', 999_999_999],
        [{ hp: [99_999, 99_999] as const }, 'hp', 99_999],
        [{ hp: [0, 520] as const }, 'hp', 0],
        [{ stamina: [-14, 95] as const }, 'stamina', -14],
        [{ stamina: [-95, 95] as const }, 'stamina', -95],
        [{ stats: [99, 99, 99, 99, 99, 99, 99, 99] as const }, 'soulLevel', 712],
        [{ stats: [1, 1, 1, 1, 1, 1, 1, 78] as const }, 'soulLevel', 5],
    ])('reads %o, as the runs showed', (f, counter, value) =>
        expect(decode(f).counters?.[counter]).toBe(value));

    const groupKeys: Record<DesEvidenceGroup, readonly string[]> = {
        /* what is left to find needs both what a level costs and what is held */
        souls: ['souls', 'expToNext'],
        hp: ['hp', 'hpMax'],
        mp: ['mp', 'mpMax'],
        stamina: ['stamina', 'staminaMax'],
        stats: [...DES_STATS, 'soulLevel', 'expStep', 'expToNext'],
        inventory: [],
        equipment: ['worn-ring1'],
        /* what's in hand and worn is read only with what's carried */
        gear: ['count-consumable-1000', 'worn-leftHand1', 'worn-chest'],
        worn: ['worn-leftHand1', 'worn-chest'],
        demons: [],
        'world-tendency': TENDENCY_WORLDS.map(w => w.counter),
        'character-tendency': ['characterTendency'],
        position: [],
        scenes: [],
        treasures: [],
        ways: [],
        /* no counters: characters.test.ts holds what it leaves out */
        characters: [],
        /* no counters: story-marks.test.ts holds what it leaves out */
        story: [],
    };
    it.each(DES_EVIDENCE_GROUPS)('DES-03: leaves out exactly what group %s reads while it is off', group => {
        const f: FakeDes = {
            souls: 5,
            rings: [113, NO_ITEM],
            weapons: [20203, EMPTY_HAND, EMPTY_HAND, EMPTY_HAND, NO_ITEM, NO_ITEM],
            armour: [101700, 200600, 301500, 401500],
            records: [[CATEGORY.goods, 1000, 3]],
        };
        const all = Object.keys(decode(f).counters ?? {});
        const without = new Set(DES_EVIDENCE_GROUPS.filter(g => g !== group));
        const kept = Object.keys(decode(f, without).counters ?? {});
        expect(kept.sort()).toEqual(all.filter(k => !groupKeys[group].includes(k)).sort());
    });

    it('DES-03: has no counters at all with every group off', () =>
        expect(decode({}, new Set()).counters).toBeUndefined());

    it('ships souls, the pools, the stats, what is carried and worn, the demons beaten, the position, the scenes, the treasures taken, the people and enemies, the worlds’ tendencies and how far the story has got, the groups the README records evidence for', () => {
        expect([...DES_TRACKED].sort()).toEqual([
            'characters', 'demons', 'equipment', 'gear', 'hp', 'inventory', 'mp', 'position', 'scenes', 'souls', 'stamina', 'stats', 'story', 'treasures', 'ways', 'world-tendency', 'worn',
        ]);
        const state = desState(
            readDesRaw(
                fakeDesMemory(
                    fakeDesGuest({
                        souls: 5,
                        rings: [113, NO_ITEM],
                        weapons: [20203, EMPTY_HAND, EMPTY_HAND, EMPTY_HAND, NO_ITEM, NO_ITEM],
                        records: [[CATEGORY.ring, 113, 1], [CATEGORY.weapon, 20203, 1], [CATEGORY.goods, 1000, 3]],
                    }),
                ),
            )!,
            1,
        );
        expect(Object.keys(state.counters ?? {}).sort()).toEqual(
            ['count-consumable-1000', 'expStep', 'expToNext', 'hp', 'hpMax', 'mp', 'mpMax', 'soulLevel', 'souls', 'stamina', 'staminaMax', ...DES_STATS, ...TENDENCY_WORLDS.map(w => w.counter), 'worn-leftHand1', 'worn-ring1'].sort(),
        );
        expect(state.inventory?.sort()).toEqual(['cling-ring', 'consumable-1000', 'weapon-20203']);
        expect(wornSlots(state)).toEqual({ leftHand1: 20203, ring1: 113 });
        expect(state.flags['beaten-phalanx']).toBe(false);
    });
});

describe('the chains', () => {
    it('asks for the mappings again when a set pointer leads to an unmapped page', () => {
        const guest = fakeDesGuest();
        const later = new Map([...guest].filter(([at]) => at >= FAKE_DES.PGD_AT));
        const now = new Map([...guest].filter(([at]) => at < FAKE_DES.PGD_AT));
        const mapped = fakeDesMemory(now, later);
        expect(readDesRaw(mapped)).not.toBeNull();
        expect(mapped.refreshes).toBe(1);
    });

    it.each([
        [FAKE_DES.PGD_AT, /game data block at 0x30200800 is unmapped after refreshing/],
        [FAKE_DES.FLAGS, /area word at .* is unmapped after refreshing/],
        [FAKE_DES.FLAGS_SLOT_TARGET, /flag manager at .* is unmapped after refreshing/],
    ])('throws when the page at %s is still unmapped after the refresh', (from, message) => {
        const guest = fakeDesGuest();
        const memory = fakeDesMemory(new Map([...guest].filter(([at]) => at < from || at >= from + 0x100000)));
        expect(() => readDesRaw(memory)).toThrow(message);
        expect(memory.refreshes).toBe(1);
    });

    it('throws when the equipment and inventory words are still unmapped after the refresh', () => {
        const guest = fakeDesGuest();
        const from = FAKE_DES.PGD_AT + EQUIP.ring1;
        const memory = fakeDesMemory(new Map([...guest].filter(([at]) => at < from || at >= FAKE_DES.PGD_AT + INVENTORY_RECORDS + 4)));
        expect(() => readDesRaw(memory)).toThrow(/the equipment at .* is unmapped after refreshing/);
        expect(memory.refreshes).toBe(1);
    });

    it('reads nothing while the executable holding the roots is not loaded', () => {
        const guest = fakeDesGuest();
        const memory = fakeDesMemory(new Map([...guest].filter(([at]) => at !== FLAGS_TOC)));
        expect(readDesRaw(memory)).toBeNull();
    });

    it.each([
        [PGD_ROOT, 0x00000008, /game data root .* is 0x8, outside the guest/],
        [FLAGS_TOC, 0x00000004, /flag table pointer .* is 0x4, outside the guest/],
        [FAKE_DES.PGD_HOLDER + 8, 0x00000100, /game data at .* is 0x100/],
        [FAKE_DES.TOC + FLAGS_TOC_SLOT, 0x00000200, /flag manager slot at .* is 0x200/],
        [FAKE_DES.FLAGS_SLOT_TARGET, 0x00000300, /flag manager at .* is 0x300/],
        [FAKE_DES.PGD_AT + INVENTORY_RECORDS, 0x00000100, /inventory records at .* is 0x100, outside the guest/],
    ])('throws when the pointer at %s reads %s', (at, value, message) =>
        expect(() => decode({ pointers: [[at, value]] })).toThrow(message));
});

describe('while the game boots', () => {
    it.each([PGD_ROOT, FLAGS_TOC, FAKE_DES.TOC + FLAGS_TOC_SLOT, FAKE_DES.FLAGS_SLOT_TARGET, FAKE_DES.PGD_HOLDER + 8])(
        'reads nothing while the pointer at %s is still 0',
        at =>
        expect(readDesRaw(fakeDesMemory(fakeDesGuest({ pointers: [[at, 0]] })))).toBeNull());
});

describe('the source', () => {
    it('serves only the pinned European build', () =>
        expect([...desSource.supportedBuildIds.keys()]).toEqual([DES_EU_BUILD]));

    it('polls a state from memory', () => {
        const session = desSource.createSession(fakeDesMemory(fakeDesGuest({ area: 0x01000000 })));
        const state = session?.poll();
        expect(state).toMatchObject({ phase: 'in_stage', locationId: 'the-nexus' });
    });
});

/* ids as the Apollo save's records hold them (run ds23): the Cling Ring 113, the Ring of Great
 * Strength 100, the Augite of Souls 99 and the Lead Demon's Soul 15 among the goods */
const { ring, goods, weapon, armour } = CATEGORY;

describe('what the player carries', () => {
    it('DES-06, DES-08: lists what is carried by its catalogue id, and nothing the catalogue lacks (a demons\' soul neither)', () => {
        const state = decode({
            records: [
                [weapon, 150200, 1],
                [goods, 1000, 99],
                [ring, 113, 1],
                'empty',
                [goods, 99, 1],
                [goods, 15, 99],
                [armour, 100700, 1],
            ],
        });
        expect(state.inventory?.sort()).toEqual([
            'armour-100700',
            'augite-of-souls',
            'cling-ring',
            'consumable-1000',
            'weapon-150200',
        ]);
    });

    it('tells a ring from goods of the same id by the record\'s category', () => {
        /* 113 is the Cling Ring among rings; among goods it's no item the catalogue names */
        expect(decode({ records: [[goods, 113, 1]] }).inventory).toEqual([]);
        expect(decode({ records: [[ring, 15, 1]] }).inventory).toEqual([]);
        expect(decode({ records: [[weapon, 113, 1], [armour, 100, 1], [weapon, 99, 1]] }).inventory).toEqual([]);
    });

    it('lists an empty inventory as nothing carried, not as unread', () =>
        expect(decode({ records: [] }).inventory).toEqual([]));

    it('reads past the first page of records and over unused ones, up to the count', () => {
        const records: Array<readonly [number, number, number] | 'empty'> = [];
        for (let i = 0; i < 300; i++) records.push(i % 3 === 0 ? [goods, 15, 1] : 'empty');
        records.push([ring, 100, 1]);
        /* past the count: never read */
        records.push([ring, 113, 1]);
        const state = decode({ records, count: 101 });
        expect(state.inventory).toEqual(['ring-of-great-strength']);
    });

    it('stops reading at the count: a page past the last record in use is never asked for', () => {
        const guest = fakeDesGuest({ records: [[ring, 100, 1], [ring, 113, 1]] });
        const firstPage = FAKE_DES.RECORDS_AT + 128 * 0x20;
        const memory = fakeDesMemory(new Map([...guest].filter(([at]) => at < firstPage || at >= firstPage + 0x10000)));
        const raw = readDesRaw(memory);
        expect(raw).not.toBeNull();
        expect(memory.refreshes).toBe(0);
    });

    it('throws when the records run out before the count', () =>
        expect(() => decode({ records: [[ring, 100, 1]], count: 2, capacity: 4 })).toThrow(
            /holds 1 records, its count says 2/,
        ));

    it('reads a full inventory: as many records as there is room for', () =>
        expect(decode({ records: [[ring, 100, 1], [ring, 113, 1]], capacity: 2 }).inventory?.sort()).toEqual([
            'cling-ring',
            'ring-of-great-strength',
        ]));

    it('lists an item carried twice once', () =>
        expect(decode({ records: [[ring, 113, 1], [ring, 113, 1]] }).inventory).toEqual(['cling-ring']));

    it('throws when more records are counted than there is room for', () =>
        expect(() => decode({ count: 5, capacity: 4 })).toThrow(/counts 5 records in room for 4/));

    it('keeps the rest of the state, with nothing carried or worn, while the records\' pointer is still 0', () => {
        const state = decode({ souls: 77, rings: [113, NO_ITEM], pointers: [[FAKE_DES.PGD_AT + INVENTORY_RECORDS, 0]] });
        expect(state).toMatchObject({ phase: 'in_stage', counters: { souls: 77 }, inventory: [] });
        expect(wornSlots(state)).toEqual({});
        expect(readFlags(state)).toEqual([]);
    });

    it('reads again when the game empties a record between the count and the records', () => {
        /* the first pass sees the old count (2) and one record left; the second the new count */
        const before = fakeDesMemory(fakeDesGuest({ records: [[ring, 100, 1]], count: 2, capacity: 4 }));
        const after = fakeDesMemory(fakeDesGuest({ records: [[ring, 100, 1]], count: 1, capacity: 4 }));
        let headReads = 0;
        const memory = {
            ...before,
            read: (address: bigint, length: number) => {
                if (address === BigInt(FAKE_DES.PGD_AT + EQUIP.leftHand1)) headReads++;
                return (headReads > 1 ? after : before).read(address, length);
            },
        };
        const raw = readDesRaw(memory);
        expect(raw?.kind === 'play' ? raw.carried.records : null).toEqual([{ category: ring, id: 100, count: 1 }]);
        expect(headReads).toBe(2);
    });

    it('throws when the records\' page is still unmapped after the refresh', () => {
        const guest = fakeDesGuest({ records: [[ring, 100, 1]] });
        const memory = fakeDesMemory(new Map([...guest].filter(([at]) => at < FAKE_DES.RECORDS_AT)));
        expect(() => readDesRaw(memory)).toThrow(/inventory at 0x30400000 is unmapped after refreshing/);
        expect(memory.refreshes).toBe(1);
    });

    it('DES-07: reads each ring slot on its own', () => {
        expect(wornSlots(decode({ rings: [113, 100] }))).toEqual({ ring1: 113, ring2: 100 });
        expect(wornSlots(decode({ rings: [NO_ITEM, 100] }))).toEqual({ ring2: 100 });
        expect(wornSlots(decode({ rings: [113, NO_ITEM] }))).toEqual({ ring1: 113 });
    });

    it('wears no ring with both slots empty, and says they are read', () => {
        const state = decode({ rings: [NO_ITEM, NO_ITEM] });
        expect(wornSlots(state)).toEqual({});
        expect(readFlags(state)).toContain('rings-worn-read');
    });

    it('DES-07: keeps a worn ring the catalogue lacks by its id', () =>
        expect(wornSlots(decode({ rings: [122, NO_ITEM] }))).toEqual({ ring1: 122 }));

    it('DES-03: leaves out the rings and key items carried alone while their group is off, every other on', () => {
        const all = new Set(DES_EVIDENCE_GROUPS.filter(g => g !== 'inventory'));
        const state = decode({ rings: [113, NO_ITEM], records: [[ring, 113, 1], [goods, 99, 1], [weapon, 20203, 1]] }, all);
        expect(state).not.toBeNull();
        expect(state.inventory).toEqual(['weapon-20203']);
        expect(wornSlots(state)).toEqual({ ring1: 113 });
    });

    it('DES-03: leaves out the rings worn alone while their group is off, every other on', () => {
        const all = new Set(DES_EVIDENCE_GROUPS.filter(g => g !== 'equipment'));
        const state = decode({ rings: [113, NO_ITEM], records: [[ring, 113, 1]] }, all);
        expect(state).not.toBeNull();
        expect(state.inventory).toEqual(['cling-ring']);
        expect(wornSlots(state)).toEqual({});
        expect(readFlags(state)).toEqual(['armour-worn-read', 'hands-read']);
    });

    it('DES-03: leaves out the inventory and what is worn while their groups are off', () => {
        const state = decode({ rings: [113, NO_ITEM], records: [[ring, 113, 1]] }, new Set());
        expect(state).not.toBeNull();
        expect(state.inventory).toBeUndefined();
        expect(state.flags).toEqual({});
    });
});

/* ids as the runs' records and slots held them (ds30, the own save): the Soldier's Shield 150800,
 * the Broadsword 20100, the Short Spear 70000, Bolt 170000, the Plate set 100600 to 400600, the
 * Crescent Moon Grass 1000; an empty hand holds the Bare Fists 100300, a bare head 101700 */
const OWN_WEAPONS = [150800, 20100, 100300, 70000, NO_ITEM, 170000] as const;
const OWN_ARMOUR = [100600, 200600, 300600, 400600] as const;
const OWN_RECORDS: FakeDes['records'] = [
    [weapon, 150800, 1],
    [weapon, 20100, 1],
    [weapon, 100300, 1],
    [weapon, 70000, 1],
    [weapon, 170000, 20],
    [armour, 100600, 1],
    [armour, 200600, 1],
    [armour, 300600, 1],
    [armour, 400600, 1],
    [goods, 1000, 9],
    [goods, 1023, 4],
    [goods, 99, 1],
];
const own = (f: FakeDes = {}, tracked: ReadonlySet<DesEvidenceGroup> = DES_ALL_GROUPS) =>
    decode({ weapons: OWN_WEAPONS, armour: OWN_ARMOUR, records: OWN_RECORDS, ...f }, tracked);

describe('DES-08: the weapons, armour and goods carried', () => {
    it('names each by its catalogue id, leaving out the empty hand', () =>
        expect(own().inventory?.sort()).toEqual([
            'ammo-170000',
            'armour-100600',
            'armour-200600',
            'armour-300600',
            'armour-400600',
            'augite-of-souls',
            'consumable-1000',
            'consumable-1023',
            'weapon-150800',
            'weapon-20100',
            'weapon-70000',
        ]));

    it('leaves out the bare head the game lists once the helmet is taken off', () =>
        expect(own({ records: [...(OWN_RECORDS ?? []), [armour, 101700, 1]] }).inventory).not.toContain('armour-101700'));

    it('counts the consumables, materials and ammunition carried, summed over their records', () => {
        const state = decode({ records: [[goods, 1000, 9], [goods, 1000, 3], [goods, 2047, 99], [weapon, 160000, 573], [weapon, 20100, 1]] });
        expect(state.counters).toMatchObject({
            [countCounter('consumable-1000')]: 12,
            [countCounter('material-2047')]: 99,
            [countCounter('ammo-160000')]: 573,
        });
        expect(Object.keys(state.counters ?? {}).filter(k => k.startsWith('count-'))).toHaveLength(3);
    });

    it('follows a quick item used: 10 Crescent Moon Grass, then 9 (run ds30)', () => {
        expect(decode({ records: [[goods, 1000, 10]] }).counters?.[countCounter('consumable-1000')]).toBe(10);
        expect(decode({ records: [[goods, 1000, 9]] }).counters?.[countCounter('consumable-1000')]).toBe(9);
    });

    const cases: Array<[string, FakeDes]> = [
        ['at the title', { area: 0xffffffff }],
        ['before the records are set up', { pointers: [[FAKE_DES.PGD_AT + INVENTORY_RECORDS, 0]] }],
    ];
    it.each(cases)('carries and wears nothing %s, nothing of it unread: an unread item would be drawn, by name', (_when, f) => {
        const state = own(f);
        expect(state.inventory).toEqual([]);
        expect(state.inventoryUnread).toBeUndefined();
        expect(wornSlots(state)).toEqual({});
        expect(readFlags(state)).toEqual([]);
        expect(state.counters?.[countCounter('consumable-1000')]).toBeUndefined();
    });

    it('DES-03: lists the gear as unread, not missing, while its group is off and the inventory group lists the rest', () => {
        const off = own({}, new Set(DES_EVIDENCE_GROUPS.filter(g => g !== 'gear')));
        expect(off.inventoryUnread).toEqual(expect.arrayContaining(['weapon-20100', 'consumable-1000', 'armour-100600']));
        expect(off.inventoryUnread).not.toContain('cling-ring');
        const keysOff = own({}, new Set(DES_EVIDENCE_GROUPS.filter(g => g !== 'inventory')));
        expect(keysOff.inventoryUnread).toEqual(expect.arrayContaining(['cling-ring', 'augite-of-souls']));
        expect(keysOff.inventoryUnread).not.toContain('weapon-20100');
        expect(own().inventoryUnread).toBeUndefined();
    });

    it('DES-03: leaves out the gear, its counts and its flag while its group is off, every other on', () => {
        const state = own();
        const off = decode(
            { weapons: OWN_WEAPONS, armour: OWN_ARMOUR, records: OWN_RECORDS },
            new Set(DES_EVIDENCE_GROUPS.filter(g => g !== 'gear')),
        );
        expect(state.inventory).toContain('weapon-20100');
        expect(off.inventory).toEqual(['augite-of-souls']);
        expect(Object.keys(off.counters ?? {}).some(k => k.startsWith('count-'))).toBe(false);
        expect(wornSlots(off)).toEqual({});
        expect(readFlags(off)).toEqual(['rings-worn-read']);
    });
});

describe('DES-09: what is in hand and worn', () => {
    it('reads the two hands, the bolts and the armour the own save wears (run ds30)', () =>
        expect(wornSlots(own())).toEqual({
            leftHand1: 150800, rightHand1: 20100, rightHand2: 70000, bolts: 170000,
            helmet: 100600, chest: 200600, gauntlets: 300600, leggings: 400600,
        }));

    it.each(WEAPON_SLOTS.map((slot, i) => [slot, i] as const))('reads the %s slot on its own', (slot, i) => {
        const weapons: [number, number, number, number, number, number] = [EMPTY_HAND, EMPTY_HAND, EMPTY_HAND, EMPTY_HAND, NO_ITEM, NO_ITEM];
        weapons[i] = i < 4 ? 20203 : 160000;
        const state = decode({ weapons, records: [[weapon, 20203, 1], [weapon, 160000, 5]] });
        expect(wornSlots(state)).toEqual({ [slot]: weapons[i] });
    });

    it.each(ARMOUR_SLOTS.map((slot, i) => [slot, i] as const))('reads the %s slot on its own', (slot, i) => {
        const armourIds: [number, number, number, number] = [101700, 201700, 301500, 401500];
        armourIds[i] = 100700 + i * 100000;
        const state = decode({ armour: armourIds, records: [[armour, armourIds[i] ?? 0, 1]] });
        expect(wornSlots(state)).toEqual({ [slot]: armourIds[i] });
    });

    it('wears nothing with the hands empty (the bare fists), no ammunition and bare armour', () =>
        expect(
            wornSlots(decode({ weapons: [EMPTY_HAND, EMPTY_HAND, EMPTY_HAND, EMPTY_HAND, NO_ITEM, NO_ITEM], armour: [101700, 201700, 301500, 401500], records: [[weapon, EMPTY_HAND, 1]] })),
        ).toEqual({}));

    it('follows the game: the helmet taken off, the Broadsword moved to the left hand (run ds30)', () => {
        const after = own({ weapons: [20100, EMPTY_HAND, EMPTY_HAND, 70000, NO_ITEM, 170000], armour: [101700, 200600, 300600, 400600] });
        expect(wornSlots(after)).toEqual({ leftHand1: 20100, rightHand2: 70000, bolts: 170000, chest: 200600, gauntlets: 300600, leggings: 400600 });
    });

    it('keeps a worn weapon or armour the catalogue lacks by its id (fail-loud.md)', () => {
        const state = decode({ weapons: [21101, EMPTY_HAND, EMPTY_HAND, EMPTY_HAND, NO_ITEM, NO_ITEM], armour: [190000, NO_ITEM, NO_ITEM, NO_ITEM] });
        expect(wornSlots(state)).toEqual({ leftHand1: 21101, helmet: 190000 });
    });

    it('DES-03: leaves out the hands and armour worn alone while their group is off, every other on', () => {
        const state = decode(
            { weapons: OWN_WEAPONS, armour: OWN_ARMOUR, records: OWN_RECORDS },
            new Set(DES_EVIDENCE_GROUPS.filter(g => g !== 'worn')),
        );
        expect(state.inventory).toContain('weapon-20100');
        expect(wornSlots(state)).toEqual({});
        expect(readFlags(state)).toEqual(['rings-worn-read']);
    });
});

describe('the equipment block, as run ds30 read it', () => {
    /* the 13 words from +0x1A8 in ds30's first snapshot, written where they lay rather than through
     * EQUIP, so a slot's offset moved in addresses.ts reads another slot's id */
    const DS30_FROM_0x1A8 = [
        0x24d10, 0x4e84, 0x187cc, 0x11170, 0xffffffff, 0x29810, 0x188f8, 0x30f98, 0x49638, 0x61cd8, 0x7a24c, 0xffffffff,
        0xffffffff,
    ];
    it('reads each hand, the ammunition and the armour at its own offset', () => {
        const state = decode({
            records: OWN_RECORDS,
            pointers: DS30_FROM_0x1A8.map((word, i) => [FAKE_DES.PGD_AT + 0x1a8 + i * 4, word] as const),
        });
        expect(wornSlots(state)).toEqual({
            leftHand1: 150800, rightHand1: 20100, rightHand2: 70000, bolts: 170000,
            helmet: 100600, chest: 200600, gauntlets: 300600, leggings: 400600,
        });
    });
});

describe('the name tables', () => {
    it('give each game id one name within its category, so no item is shown as another', () => {
        const lists: Array<[number, number]> = [
            [CATEGORY.weapon, DES_WEAPONS.length + DES_AMMO.length],
            [CATEGORY.armour, DES_ARMOUR.length],
            [CATEGORY.ring, DES_RINGS.length],
            [CATEGORY.goods, DES_KEYS.length + DES_CONSUMABLES.length + DES_MATERIALS.length],
        ];
        for (const [category, total] of lists) expect(DES_NAMED.get(category)?.size, String(category)).toBe(total);
    });

    it('name no empty slot: not the empty hand, not a bare armour id', () => {
        expect(DES_WEAPONS.some(([id]) => id === EMPTY_HAND)).toBe(false);
        expect(DES_ARMOUR.some(([id]) => [101700, 201700, 301500, 401500].includes(id))).toBe(false);
    });
});

describe('DES-14: the demons beaten', () => {
    const beatenOf = (state: ReturnType<typeof decode>) =>
        Object.entries(state.flags)
            .filter(([k, v]) => k.startsWith('beaten-') && v)
            .map(([k]) => k);

    /* each demon's flag number, written out here, not read from addresses.ts */
    it.each([
        ['phalanx', 4096],
        ['tower-knight', 4224],
        ['penetrator', 4360],
        ['armor-spider', 6174],
        ['flamelurker', 6272],
        ['dragon-god', 6400],
        ['fools-idol', 5123],
        ['maneater', 5251],
        ['old-monk', 5380],
        ['adjudicator', 4756],
        ['old-hero', 4895],
        ['storm-king', 4992],
        ['leechmonger', 5650],
        ['dirty-colossus', 5770],
        ['maiden-astraea', 5888],
    ])('reads %s beaten from flag %i alone', (boss, flag) => {
        expect(beatenOf(decode({ eventFlags: [flag] }))).toEqual([`beaten-${boss}`]);
        /* its neighbours on either side, in the same and the next byte, beat no demon */
        expect(beatenOf(decode({ eventFlags: [flag - 1, flag + 1] }))).toEqual([]);
    });

    it('reads every demon the manual names, each false with no flag set', () => {
        const state = decode({ eventFlags: [] });
        const read = Object.keys(state.flags).filter(k => k.startsWith('beaten-'));
        expect(read).toHaveLength(15);
        expect(beatenOf(state)).toEqual([]);
    });

    it("reads the palace's last demon (4480) and the worlds' clears (8010-8014) as no demon the manual names", () =>
        expect(beatenOf(decode({ eventFlags: [4480, 8010, 8011, 8012, 8013, 8014] }))).toEqual([]));

    it('reads the bit within the byte from the low end: flag 4096 is byte 512, bit 0', () => {
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ eventFlags: [4096] })));
        if (raw?.kind !== 'play') throw new Error('no play read');
        expect(raw.eventFlags.readUInt8(512)).toBe(1);
        expect(eventFlagSet(raw.eventFlags, 4096)).toBe(true);
        expect(eventFlagSet(raw.eventFlags, 4103)).toBe(false);
    });

    it('leaves the demons out while the group is off: unknown, not unbeaten', () => {
        const tracked = new Set([...DES_ALL_GROUPS].filter(g => g !== 'demons'));
        const state = decode({ eventFlags: [4096] }, tracked);
        expect(state.phase).toBe('in_stage');
        expect(Object.keys(state.flags).filter(k => k.startsWith('beaten-'))).toEqual([]);
    });

    it('names no demon at the title, where no save is loaded', () => {
        const state = decode({ area: 0xffffffff, eventFlags: [4096] });
        expect(state.phase).toBe('title');
        expect(Object.keys(state.flags).filter(k => k.startsWith('beaten-'))).toEqual([]);
    });

    it('reads the title without the event flags, which a save only maps once loaded', () => {
        const memory = fakeDesMemory(fakeDesGuest({ area: 0xffffffff, noEventFlags: true }));
        expect(readDesRaw(memory)?.kind).toBe('title');
        expect(memory.refreshes).toBe(0);
    });

    it('asks for the mappings again when the event flags map after the area word', () => {
        const guest = fakeDesGuest({ eventFlags: [4096] });
        const isFlags = (at: number) => at >= FAKE_DES.FLAGS && at < FAKE_DES.FLAGS + FLAGS_BYTES;
        const memory = fakeDesMemory(
            new Map([...guest].filter(([at]) => !isFlags(at))),
            new Map([...guest].filter(([at]) => isFlags(at))),
        );
        const raw = readDesRaw(memory);
        expect(memory.refreshes).toBe(1);
        if (!raw) throw new Error('no read');
        expect(raw.kind).toBe('play');
        expect(desState(raw, 1, DES_ALL_GROUPS).flags['beaten-phalanx']).toBe(true);
    });

    it.each(Object.entries(DEMON_FLAG))(
        '%s (flag %i) sits inside the flags read and outside the per-world banks a warp swaps',
        (_boss, flag) => {
            expect(flag).toBeLessThan(FLAGS_BYTES * 8);
            expect(flag >= 0 && flag < 3200).toBe(false);
            expect(flag >= 8192 && flag < 12288).toBe(false);
        },
    );

    it('gives every demon its own flag', () =>
        expect(new Set(Object.values(DEMON_FLAG)).size).toBe(Object.keys(DEMON_FLAG).length));

    it('throws when the event flags are still unmapped after the refresh', () => {
        const memory = fakeDesMemory(fakeDesGuest({ noEventFlags: true }));
        expect(() => readDesRaw(memory)).toThrow(/the event flags at 0x30100000 is unmapped after refreshing/);
        expect(memory.refreshes).toBe(1);
    });

    it('is tracked in the shipped set (README, Verification and Caveats)', () => expect(DES_TRACKED.has('demons')).toBe(true));
});
