import { GameStateSchema } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { FLAGS_TOC, FLAGS_TOC_SLOT, PGD_ROOT } from './addresses.js';
import { DES_ALL_GROUPS, DES_EVIDENCE_GROUPS, DES_TRACKED, type DesEvidenceGroup } from './evidence.js';
import { FAKE_DES, fakeDesGuest, fakeDesMemory, type FakeDes } from './fixtures/fake-des.js';
import { DES_EU_BUILD, DES_STATS, desSource, desState, readDesRaw } from './source.js';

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
    };
    it.each(DES_EVIDENCE_GROUPS)('DES-03: leaves out exactly what group %s reads while it is off', group => {
        const all = Object.keys(decode().counters ?? {});
        const without = new Set(DES_EVIDENCE_GROUPS.filter(g => g !== group));
        const kept = Object.keys(decode({}, without).counters ?? {});
        expect(kept.sort()).toEqual(all.filter(k => !groupKeys[group].includes(k)).sort());
    });

    it('DES-03: has no counters at all with every group off', () =>
        expect(decode({}, new Set()).counters).toBeUndefined());

    it('ships souls, HP and stamina, the groups the README records evidence for', () => {
        expect([...DES_TRACKED].sort()).toEqual(['hp', 'souls', 'stamina']);
        const state = desState(readDesRaw(fakeDesMemory(fakeDesGuest()))!, 1);
        expect(Object.keys(state.counters ?? {}).sort()).toEqual(['hp', 'hpMax', 'souls', 'stamina', 'staminaMax']);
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
