import { GameStateSchema } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { FLAGS_TOC, PGD_ROOT } from './addresses.js';
import { DES_ALL_GROUPS, DES_EVIDENCE_GROUPS, DES_TRACKED, type DesEvidenceGroup } from './evidence.js';
import { FAKE_DES, fakeDesGuest, fakeDesMemory, type FakeDes } from './fixtures/fake-des.js';
import { DES_EU_BUILD, desSource, desState, readDesRaw } from './source.js';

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
});

describe('DES-02: place', () => {
    it.each([
        [0x01000000, 'the-nexus'],
        [0x08000000, 'tutorial'],
        [0x02000000, 'gates-of-boletaria'],
        [0x02010000, 'the-lords-path'],
        [0x06020000, 'underground-temple'],
    ])('area %s is %s', (area, id) => expect(decode({ area }).locationId).toBe(id));

    it.each([0x07000000, 0x02040000, 0x00000000])('throws on area %s, no place the pack knows', area =>
        expect(() => decode({ area })).toThrow(/no place the pack knows/));
    it('throws on low bytes no run has shown', () =>
        expect(() => decode({ area: 0x01000001 })).toThrow(/low bytes/));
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

    it.each([
        [{ souls: -1 }, /souls -1/],
        [{ souls: 1_000_000_000 }, /souls 1000000000/],
        [{ hp: [600, 520] as const }, /HP 600 is outside 0..520/],
        [{ hp: [0, 0] as const }, /HP maximum 0/],
        [{ mp: [1, 100_000] as const }, /MP maximum 100000/],
        [{ stamina: [-5, 90] as const }, /stamina -5/],
        [{ stats: [0, 11, 13, 14, 12, 9, 10, 11] }, /vitality 0/],
        [{ stats: [15, 11, 13, 14, 12, 9, 10, 100] }, /luck 100/],
        [{ stats: [10, 10, 10, 10, 10, 10, 10, 10] }, /soul level 0/],
    ])('throws on %o rather than show it', (f, message) => expect(() => decode(f)).toThrow(message));

    it.each(DES_EVIDENCE_GROUPS)('DES-03: leaves out what group %s reads while it is off', group => {
        const all = Object.keys(decode().counters ?? {});
        const without = new Set(DES_EVIDENCE_GROUPS.filter(g => g !== group));
        const kept = Object.keys(decode({}, without).counters ?? {});
        expect(kept.length).toBeLessThan(all.length);
        expect(kept.every(k => all.includes(k))).toBe(true);
    });

    it('DES-03: has no counters at all with every group off', () =>
        expect(decode({}, new Set()).counters).toBeUndefined());

    it('ships only the groups evidence.ts names as tracked', () => {
        const state = desState(readDesRaw(fakeDesMemory(fakeDesGuest()))!, 1);
        const shipped = new Set(Object.keys(state.counters ?? {}));
        const expected = new Set(Object.keys(decode({}, DES_TRACKED).counters ?? {}));
        expect(shipped).toEqual(expected);
    });
});

describe('the chains', () => {
    it('reads nothing while a page is unmapped, and asks for the mappings again first', () => {
        const guest = fakeDesGuest();
        const later = new Map([...guest].filter(([at]) => at >= FAKE_DES.PGD_AT));
        const now = new Map([...guest].filter(([at]) => at < FAKE_DES.PGD_AT));
        const memory = fakeDesMemory(now);
        expect(readDesRaw(memory)).toBeNull();
        expect(memory.refreshes).toBe(1);
        const mapped = fakeDesMemory(now, later);
        expect(readDesRaw(mapped)).not.toBeNull();
        expect(mapped.refreshes).toBe(1);
    });

    it.each([
        [PGD_ROOT, 0x00000008, /game data root .* is 0x8, outside the guest/],
        [FLAGS_TOC, 0x00000004, /flag table pointer .* is 0x4, outside the guest/],
        [FAKE_DES.PGD_HOLDER + 8, 0x00000100, /game data at .* is 0x100/],
    ])('throws when the pointer at %s reads %s', (at, value, message) =>
        expect(() => decode({ pointers: [[at, value]] })).toThrow(message));
});

describe('while the game boots', () => {
    it.each([PGD_ROOT, FLAGS_TOC])('reads nothing while the pointer at %s is still 0', at =>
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
