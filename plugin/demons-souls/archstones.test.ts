import { evaluate, type GameState } from '@mabelguide/sdk';
import { describe, expect, it } from 'vitest';
import { DEMON_FLAG } from './addresses.js';
import { archstoneOf } from './archstones.js';
import { fakeDesGuest, fakeDesMemory, type FakeDes } from './fixtures/fake-des.js';
import { desState, readDesRaw } from './source.js';

describe('DES-25: the archstone a demon leaves', () => {
    const PALACE = 0x02000000;
    const state = (f: FakeDes): GameState => {
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ area: PALACE, ...f })));
        if (!raw) throw new Error('no read');
        return desState(raw, 1);
    };
    const hidden = (f: FakeDes) => {
        const when = archstoneOf(PALACE, { model: 'o0300', id: 1975 })?.hiddenWhen;
        if (!when) throw new Error('nothing hides it');
        return evaluate(when, state(f));
    };
    it('is off the map until its demon is beaten, whichever others are', () => {
        expect(hidden({})).toBe('met');
        expect(hidden({ eventFlags: Object.values(DEMON_FLAG).filter(f => f !== DEMON_FLAG.phalanx) })).toBe('met');
        expect(hidden({ eventFlags: [DEMON_FLAG.phalanx] })).toBe('unmet');
    });
    it('stays off it while the world loads', () => expect(hidden({ loading: true })).toBe('met'));
});
