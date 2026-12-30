import { evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it, vi } from 'vitest';
import { CHARACTER_ROOT, CUTSCENE_ROOT } from './addresses.js';
import { fakeDesGuest, fakeDesMemory, type FakeDes } from './fixtures/fake-des.js';
import { desPack } from './pack.js';
import { DES_BLOCKS } from './places.js';
import { DES_ALL_GROUPS, DES_EVIDENCE_GROUPS } from './evidence.js';
import { desState, readDesRaw } from './source.js';
import { TREASURE_SETS, takenWhen } from './treasures.js';

/* not a budget: these tests build a whole save, seconds each in a loaded check */
vi.setConfig({ testTimeout: 60_000 });

const VALLEY = 0x05000000;
const SHRINE = 0x03010000;

function decode(area: number, eventFlags: readonly number[], tracked = DES_ALL_GROUPS, more: FakeDes = {}): GameState {
    const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ area, eventFlags, ...more })));
    if (!raw) throw new Error('no read');
    return desState(raw, 1, tracked);
}

describe('DES-24: a treasure taken', () => {
    it.each([10_240, 10_247, 10_752, 12_287, 14_397, 14_399])('is its flag, %i, set, and no other', flag => {
        expect(evaluate(takenWhen(VALLEY, flag), decode(VALLEY, [flag]))).toBe('met');
        expect(evaluate(takenWhen(VALLEY, flag), decode(VALLEY, [flag - 1, flag + 1, flag - 8, flag + 8]))).toBe('unmet');
    });
    it('in another world than the one in play is unknown, whatever this world’s flag says', () => {
        expect(evaluate(takenWhen(SHRINE, 10_423), decode(VALLEY, [10_423]))).toBe('unknown');
        expect(evaluate(takenWhen(SHRINE, 10_423), decode(VALLEY, []))).toBe('unknown');
    });
    it('is the same in every part of a world', () => expect(evaluate(takenWhen(VALLEY + 0x10000, 10_423), decode(VALLEY, [10_423]))).toBe('met'));
    const without = (group: string) => new Set(DES_EVIDENCE_GROUPS.filter(g => g !== group));
    it.each<[string, FakeDes, typeof DES_ALL_GROUPS]>([
        ['with neither the character nor the cutscene player', { loading: true }, DES_ALL_GROUPS],
        ['with no character', { pointers: [[CHARACTER_ROOT, 0]] }, DES_ALL_GROUPS],
        ['with no cutscene player', { pointers: [[CUTSCENE_ROOT, 0]] }, DES_ALL_GROUPS],
        ['with loads not told from play', { loading: true }, without('scenes')],
    ])('is unknown while a world loads, %s', (_, more, tracked) => {
        const state = decode(VALLEY, [10_423], tracked, more);
        expect(state.phase).toBe(tracked === DES_ALL_GROUPS ? 'loading' : 'in_stage');
        expect(evaluate(takenWhen(VALLEY, 10_423), state)).toBe('unknown');
    });
    it('is known through a cutscene', () => expect(evaluate(takenWhen(VALLEY, 10_423), decode(VALLEY, [10_423], DES_ALL_GROUPS, { cutsceneSlot: 0 }))).toBe('met'));
    it('is unknown while the group is off', () => {
        const off = decode(VALLEY, [10_423], without('treasures'));
        expect(off.phase).toBe('in_stage');
        expect(evaluate(takenWhen(VALLEY, 10_423), off)).toBe('unknown');
    });
    it('refuses a flag the app isn’t sent', () => {
        for (const flag of [10_239, 14_400]) expect(() => takenWhen(VALLEY, flag)).toThrow(/no treasure/);
    });
    it('has its set declared by the pack for each world a map draws', () => {
        const worlds = DES_BLOCKS.filter((b, i) => DES_BLOCKS.findIndex(o => o.area >>> 24 === b.area >>> 24) === i);
        const named = worlds.map(b => Object.keys(decode(b.area, [], without('ways')).flagSets ?? {}));
        expect(new Set(named.flat())).toEqual(new Set(TREASURE_SETS));
        expect(desPack.catalogue.flagSets).toEqual(expect.arrayContaining([...TREASURE_SETS]));
    });
});
