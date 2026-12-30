import { evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it, vi } from 'vitest';
import { DEMON_FLAG } from './addresses.js';
import { DES_ALL_GROUPS, DES_EVIDENCE_GROUPS } from './evidence.js';
import { fakeDesGuest, fakeDesMemory, type FakeDes } from './fixtures/fake-des.js';
import { desPack } from './pack.js';
import { DES_BLOCKS } from './places.js';
import { desState, readDesRaw } from './source.js';
import { absentWhen, openedWhen, PART_WAYS, WAY_SETS, type Opened } from './ways.js';

/* not a budget: these tests build a whole save, seconds each in a loaded check */
vi.setConfig({ testTimeout: 60_000 });

const PALACE = 0x02000000;
const LATRIA = 0x04000000;
const TUNNEL = 0x06000000;
const TUTORIAL = 0x08010000;

function decode(area: number, eventFlags: readonly number[], tracked = DES_ALL_GROUPS, more: FakeDes = {}): GameState {
    const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ area, eventFlags, ...more })));
    if (!raw) throw new Error('no read');
    return desState(raw, 1, tracked);
}
const isOpen = (area: number, opened: Opened, state: GameState) => evaluate(openedWhen(area, opened), state);

describe('DES-33: a way open', () => {
    it.each([0, 7, 8, 211, 1_201, 1_727])('is its flag, %i, set, and no other', flag => {
        const others = [flag - 1, flag + 1, flag - 8, flag + 8].filter(f => f >= 0);
        expect(isOpen(PALACE, { set: flag }, decode(PALACE, [flag]))).toBe('met');
        expect(isOpen(PALACE, { set: flag }, decode(PALACE, others))).toBe('unmet');
        expect(isOpen(PALACE, { clear: flag }, decode(PALACE, [flag]))).toBe('unmet');
        expect(isOpen(PALACE, { clear: flag }, decode(PALACE, others))).toBe('met');
    });
    it('goes by any or by all of several, as its scripts do', () => {
        const [any, all] = [{ any: [{ set: 3 }, { set: 5 }] }, { all: [{ set: 3 }, { set: 5 }] }];
        const read = (opened: Opened) => [[], [3], [5], [3, 5]].map(flags => isOpen(TUNNEL, opened, decode(TUNNEL, flags)));
        expect(read(any)).toEqual(['unmet', 'met', 'met', 'met']);
        expect(read(all)).toEqual(['unmet', 'unmet', 'unmet', 'met']);
    });
    it('of the Tutorial is read from its own flags', () => {
        expect(isOpen(TUTORIAL, { set: 14_291 }, decode(TUTORIAL, [14_291]))).toBe('met');
        expect(isOpen(TUTORIAL, { set: 14_291 }, decode(TUTORIAL, []))).toBe('unmet');
    });
    it('behind a demon is that part’s demon beaten, whichever others are, from anywhere', () => {
        const others = Object.values(DEMON_FLAG).filter(f => f !== DEMON_FLAG.phalanx);
        expect(isOpen(PALACE, 'demon', decode(LATRIA, [DEMON_FLAG.phalanx]))).toBe('met');
        expect(isOpen(PALACE, 'demon', decode(PALACE, others))).toBe('unmet');
    });
    it('of a fog the game puts there later is off the map until then, and only then', () => {
        const later = [...(PART_WAYS.get(PALACE)?.ways ?? [])].flatMap(w => absentWhen(PALACE, w) ?? []);
        expect(later).toHaveLength(2);
        for (const absent of later) expect([decode(PALACE, []), decode(PALACE, [0]), decode(LATRIA, [])].map(s => evaluate(absent, s))).toEqual(['met', 'unmet', 'unknown']);
    });
    /* `clear` above all: a flag not read must not pass for one not set */
    it.each<[string, () => GameState]>([
        ['in another world than the one in play', () => decode(LATRIA, [0])],
        ['while a world loads', () => decode(PALACE, [0], DES_ALL_GROUPS, { loading: true })],
        ['at the title', () => desState({ kind: 'title' }, 1, DES_ALL_GROUPS)],
        ['while the group is off', () => decode(PALACE, [0], new Set(DES_EVIDENCE_GROUPS.filter(g => g !== 'ways')))],
    ])('is unknown %s', (_, state) => {
        for (const opened of [{ set: 0 }, { clear: 0 }, { any: [{ clear: 0 }, { set: 1 }] }]) expect(isOpen(PALACE, opened, state())).toBe('unknown');
    });
    it('refuses a flag the app isn’t sent, and a demon the app leaves out', () => {
        for (const flag of [-1, 1_728]) expect(() => openedWhen(PALACE, { set: flag })).toThrow(/no way/);
        expect(() => openedWhen(0x02030000, 'demon')).toThrow(/no demon/);
    });
    it('has every flag of the table sent, in sets the pack declares', () => {
        for (const [area, { ways }] of PART_WAYS) for (const { opened } of ways) if (opened) expect(isOpen(area, opened, decode(area, []))).not.toBe('unknown');
        expect(desPack.catalogue.flagSets).toEqual(expect.arrayContaining([...WAY_SETS]));
        const sent = [...new Set(DES_BLOCKS.map(b => b.area >>> 24))].flatMap(w => Object.keys(decode(w * 2 ** 24, []).flagSets ?? {}));
        for (const set of sent) expect(desPack.catalogue.flagSets).toContain(set);
    });
});

describe('DES-34: what the ways are called', () => {
    const labels = [...PART_WAYS.values()].flatMap(p => p.ways);
    it('says what the player sees there, in the same few words everywhere', () =>
        expect([...new Set(labels.map(w => w.label))].sort()).toEqual(['Door', 'Drawbridge', 'Fog Gate', 'Gate', 'Handle', 'Lever', 'Lift']));
    it('has a demon’s fog read as any other', () => {
        const fog = labels.filter(w => w.kind === 'fog');
        expect(new Set(fog.map(w => w.opened === 'demon'))).toEqual(new Set([true, false]));
        expect(new Set(fog.map(w => w.label))).toEqual(new Set(['Fog Gate']));
    });
    it('pins nothing twice', () => {
        for (const [area, { ways, ladders }] of PART_WAYS) {
            const spots = [...ways.map(w => JSON.stringify(w.at)), ...ladders.flatMap(l => [l.top, l.bottom]).map(region => JSON.stringify({ region }))];
            expect(new Set(spots).size, area.toString(16)).toBe(spots.length);
        }
    });
});
