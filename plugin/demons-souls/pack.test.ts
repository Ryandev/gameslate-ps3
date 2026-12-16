import fs from 'node:fs';
import { checkCatalogue, layoutCounterIds } from '@gameslate/sdk';
import { describe, expect, it } from 'vitest';
import { desPack } from './pack.js';
import { DES_PLACES } from './places.js';
import { fakeDesGuest, fakeDesMemory } from './fixtures/fake-des.js';
import { desState, readDesRaw } from './source.js';

describe("the Demon's Souls pack", () => {
    it('names only what its catalogue declares', () =>
        expect(checkCatalogue(desPack.catalogue)).toEqual([]));

    it('DES-03: still lists the counters the state leaves out, so the app draws them not tracked', () => {
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest()));
        if (!raw) throw new Error('no read');
        const state = desState(raw, 1);
        const listed = desPack.catalogue.inventoryLayouts.flatMap(l =>
            l.kind === 'counters' ? layoutCounterIds(l, state) : [],
        );
        expect(listed).toEqual(expect.arrayContaining(['soulLevel', 'mp', 'stamina', 'vitality', 'luck']));
        expect(state.counters?.['soulLevel']).toBeUndefined();
    });
});

describe('the README', () => {
    it("DES-04: its Caveats, before Limitations and pointing to it, name each gap a player meets", () => {
        const readme = fs.readFileSync(new URL('./README.md', import.meta.url), 'utf8');
        const start = readme.indexOf('\n## Caveats\n');
        const end = readme.indexOf('\n## Limitations\n');
        expect(start).toBeGreaterThan(0);
        expect(end).toBeGreaterThan(start);
        const caveats = readme.slice(start, end);
        expect(caveats).toContain('](#limitations)');
        const items = caveats.split('\n- ').slice(1);
        const item = (topic: RegExp) => {
            const found = items.filter(i => topic.test(i));
            expect(found, String(topic)).toHaveLength(1);
            return found[0] ?? '';
        };
        expect(item(/^\*\*Loading, cutscenes and the in-game menu/)).toMatch(/read as play/);
        expect(item(/^\*\*Two areas/)).toMatch(/not tracked yet/);
        expect(item(/^\*\*HP's maximum in soul form/)).toMatch(/\(untested\)/);
        expect(items).toHaveLength(3);
    });
});

describe('the top row', () => {
    it('names each count as its counter does, so one value has one name (design rule 7)', () => {
        for (const cell of desPack.catalogue.counterRow ?? []) {
            if (cell.kind !== 'count') continue;
            const counter = desPack.catalogue.counters.find(c => c.id === cell.counter);
            expect(cell.label, cell.counter).toBe(counter?.label);
        }
    });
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
    it('names the area, then what the state holds', () =>
        expect(desPack.describeState?.(state('tutorial', { soulLevel: 12, souls: 830, hp: 300, hpMax: 410 }))).toEqual([
            'In Tutorial',
            'Soul level 12',
            '830 souls',
            '300/410 HP',
        ]));
    it('names the Nexus once', () => expect(desPack.describeState?.(state('the-nexus'))).toEqual(['In The Nexus']));
    it('DES-02: names a world as the HUD writes it, once for the AI', () =>
        expect(desPack.describeState?.(state('shrine-of-storms'))).toEqual(['In Shrine of Storms']));
    it('says when the area is one the pack cannot name yet', () =>
        expect(desPack.describeState?.(state('elsewhere'))).toEqual(['In an area not tracked yet']));
    it('says the title outside a world', () =>
        expect(desPack.describeState?.(state('menus', undefined, 'title'))).toEqual(['At the title screen']));
    it('throws on a place it lacks', () => expect(() => desPack.describeState?.(state('nowhere'))).toThrow(/no place/));
});

describe('places', () => {
    it('lists Menus, the Nexus, the Tutorial, the five worlds and Elsewhere, each once', () =>
        expect([...DES_PLACES.keys()]).toEqual([
            'menus',
            'the-nexus',
            'tutorial',
            'boletarian-palace',
            'shrine-of-storms',
            'tower-of-latria',
            'valley-of-defilement',
            'stonefang-tunnel',
            'elsewhere',
        ]));
});
