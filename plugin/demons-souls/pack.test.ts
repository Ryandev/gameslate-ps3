import { checkCatalogue } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { desPack } from './pack.js';
import { DES_PLACES } from './places.js';

describe("the Demon's Souls pack", () => {
    it('names only what its catalogue declares', () =>
        expect(checkCatalogue(desPack.catalogue)).toEqual([]));
});

describe('describeState', () => {
    const state = (locationId: string, counters?: Record<string, number>, phase: 'title' | 'in_stage' = 'in_stage') => ({
        phase,
        provenance: { source: 'ram' as const, asOf: 1 },
        locationId,
        position: null,
        objectives: {},
        flags: {},
        ...(counters ? { counters } : {}),
    });
    it('names the area and its world, then what the state holds', () =>
        expect(desPack.describeState?.(state('inner-ward', { soulLevel: 12, souls: 830, hp: 300, hpMax: 410 }))).toEqual([
            'In Inner Ward (Boletarian Palace)',
            'Soul level 12',
            '830 souls',
            '300/410 HP',
        ]));
    it('names the Nexus once', () => expect(desPack.describeState?.(state('the-nexus'))).toEqual(['In The Nexus']));
    it('says the title outside a world', () =>
        expect(desPack.describeState?.(state('menus', undefined, 'title'))).toEqual(['At the title screen']));
    it('throws on a place it lacks', () => expect(() => desPack.describeState?.(state('nowhere'))).toThrow(/no place/));
});

describe('places', () => {
    it('gives every place its own id', () => expect(DES_PLACES.size).toBe(19));
});
