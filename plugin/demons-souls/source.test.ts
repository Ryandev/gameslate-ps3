import { GameStateSchema } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { CATEGORY, EQUIP, FLAGS_TOC, FLAGS_TOC_SLOT, INVENTORY_RECORDS, NO_ITEM, PGD_ROOT } from './addresses.js';
import { DES_ALL_GROUPS, DES_EVIDENCE_GROUPS, DES_TRACKED, type DesEvidenceGroup } from './evidence.js';
import { FAKE_DES, fakeDesGuest, fakeDesMemory, type FakeDes } from './fixtures/fake-des.js';
import { DES_EU_BUILD, DES_STATS, WORN_UNNAMED, desSource, desState, readDesRaw, wornFlag } from './source.js';

function decode(f: FakeDes = {}, tracked: ReadonlySet<DesEvidenceGroup> = DES_ALL_GROUPS) {
    const raw = readDesRaw(fakeDesMemory(fakeDesGuest(f)));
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
});

describe('DES-02: place', () => {
    it.each([
        [0x01000000, 'the-nexus'],
        [0x08000000, 'tutorial'],
        [0x02000000, 'boletarian-palace'],
        [0x02010000, 'boletarian-palace'],
        [0x02020000, 'boletarian-palace'],
        [0x02030000, 'boletarian-palace'],
        [0x03010000, 'shrine-of-storms'],
        [0x03020000, 'shrine-of-storms'],
        [0x03030000, 'shrine-of-storms'],
        [0x04000000, 'tower-of-latria'],
        [0x04010000, 'tower-of-latria'],
        [0x05000000, 'valley-of-defilement'],
        [0x05010000, 'valley-of-defilement'],
        [0x05020000, 'valley-of-defilement'],
        [0x06000000, 'stonefang-tunnel'],
        [0x06010000, 'stonefang-tunnel'],
        /* blocks whose placed save didn't load (README, Limitations), a world the game never names,
         * and words that are no area */
        [0x04020000, 'elsewhere'],
        [0x06020000, 'elsewhere'],
        [0x07000000, 'elsewhere'],
        [0x01000001, 'elsewhere'],
        [0x00000000, 'elsewhere'],
    ])('area %s is %s', (area, id) => expect(decode({ area }).locationId).toBe(id));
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
        }));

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
        expect(state).toMatchObject({ phase: 'in_stage', locationId: 'boletarian-palace' });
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
        souls: ['souls'],
        hp: ['hp', 'hpMax'],
        mp: ['mp', 'mpMax'],
        stamina: ['stamina', 'staminaMax'],
        stats: [...DES_STATS, 'soulLevel'],
        inventory: [],
        equipment: [],
    };
    it.each(DES_EVIDENCE_GROUPS)('DES-03: leaves out exactly what group %s reads while it is off', group => {
        const all = Object.keys(decode().counters ?? {});
        const without = new Set(DES_EVIDENCE_GROUPS.filter(g => g !== group));
        const kept = Object.keys(decode({}, without).counters ?? {});
        expect(kept.sort()).toEqual(all.filter(k => !groupKeys[group].includes(k)).sort());
    });

    it('DES-03: has no counters at all with every group off', () =>
        expect(decode({}, new Set()).counters).toBeUndefined());

    it('ships souls, HP, stamina, what is carried and the rings worn, the groups the README records evidence for', () => {
        expect([...DES_TRACKED].sort()).toEqual(['equipment', 'hp', 'inventory', 'souls', 'stamina']);
        const state = desState(readDesRaw(fakeDesMemory(fakeDesGuest({ rings: [113, NO_ITEM], records: [[CATEGORY.ring, 113, 1]] })))!, 1);
        expect(Object.keys(state.counters ?? {}).sort()).toEqual(['hp', 'hpMax', 'souls', 'stamina', 'staminaMax']);
        expect(state.inventory).toEqual(['cling-ring']);
        expect(state.flags[wornFlag('cling-ring')]).toBe(true);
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
    it('DES-06: lists the rings and key items carried, and nothing the catalogue lacks (a demons\' soul neither)', () => {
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
        expect(state.inventory?.sort()).toEqual(['augite-of-souls', 'cling-ring']);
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
        for (let i = 0; i < 300; i++) records.push(i % 3 === 0 ? [goods, 1000, 1] : 'empty');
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

    it('keeps the rest of the state, and leaves the inventory out, while the records\' pointer is still 0', () => {
        const state = decode({ souls: 77, rings: [113, NO_ITEM], pointers: [[FAKE_DES.PGD_AT + INVENTORY_RECORDS, 0]] });
        expect(state).toMatchObject({ phase: 'in_stage', counters: { souls: 77 } });
        expect(state.inventory).toBeUndefined();
        expect(state.flags[wornFlag('cling-ring')]).toBe(true);
    });

    it('reads again when the game empties a record between the count and the records', () => {
        /* the first pass sees the old count (2) and one record left; the second the new count */
        const before = fakeDesMemory(fakeDesGuest({ records: [[ring, 100, 1]], count: 2, capacity: 4 }));
        const after = fakeDesMemory(fakeDesGuest({ records: [[ring, 100, 1]], count: 1, capacity: 4 }));
        let headReads = 0;
        const memory = {
            ...before,
            read: (address: bigint, length: number) => {
                if (address === BigInt(FAKE_DES.PGD_AT + EQUIP.ring1)) headReads++;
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

    it('DES-07: sets the worn flag of each ring in the two ring slots, and clears the rest', () => {
        const { flags } = decode({ rings: [113, 100], records: [[ring, 113, 1], [ring, 100, 1]] });
        expect(flags[wornFlag('cling-ring')]).toBe(true);
        expect(flags[wornFlag('ring-of-great-strength')]).toBe(true);
        expect(flags[wornFlag('thiefs-ring')]).toBe(false);
        expect(Object.values(flags).filter(Boolean)).toHaveLength(2);
    });

    it('reads each ring slot on its own', () => {
        expect(decode({ rings: [NO_ITEM, 100] }).flags[wornFlag('ring-of-great-strength')]).toBe(true);
        expect(decode({ rings: [113, NO_ITEM] }).flags[wornFlag('cling-ring')]).toBe(true);
    });

    it('wears no ring with both slots empty', () =>
        expect(Object.values(decode({ rings: [NO_ITEM, NO_ITEM] }).flags).some(Boolean)).toBe(false));

    it('DES-07: keeps a worn ring the catalogue lacks by its id', () =>
        expect(decode({ rings: [122, NO_ITEM] }).flags).toMatchObject({ [`${WORN_UNNAMED}122`]: true }));

    it('DES-03: leaves out the inventory alone while its group is off, every other on', () => {
        const all = new Set(DES_EVIDENCE_GROUPS.filter(g => g !== 'inventory'));
        const state = decode({ rings: [113, NO_ITEM], records: [[ring, 113, 1]] }, all);
        expect(state).not.toBeNull();
        expect(state.inventory).toBeUndefined();
        expect(state.flags[wornFlag('cling-ring')]).toBe(true);
    });

    it('DES-03: leaves out the worn flags alone while their group is off, every other on', () => {
        const all = new Set(DES_EVIDENCE_GROUPS.filter(g => g !== 'equipment'));
        const state = decode({ rings: [113, NO_ITEM], records: [[ring, 113, 1]] }, all);
        expect(state).not.toBeNull();
        expect(state.inventory).toEqual(['cling-ring']);
        expect(state.flags).toEqual({});
    });

    it('DES-03: leaves out the inventory and the worn flags while their groups are off', () => {
        const state = decode({ rings: [113, NO_ITEM], records: [[ring, 113, 1]] }, new Set());
        expect(state).not.toBeNull();
        expect(state.inventory).toBeUndefined();
        expect(state.flags).toEqual({});
    });
});
