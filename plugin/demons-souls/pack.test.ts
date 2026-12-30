import fs from 'node:fs';
import path from 'node:path';
import { checkCatalogue, createEvaluationContext, evaluate, getCounterView, layoutCounterIds, namesMatcher, unseenNames, type GameState } from '@mabelguide/sdk';
import { CATEGORY, INVENTORY_RECORDS, NO_ITEM } from './addresses.js';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { describeSave } from './facts.js';
import { desPack } from './pack.js';
import { DES_AMMO, DES_ARMOUR, DES_WEAPONS, type DesGear } from './gear.js';
import { DES_PLACES } from './places.js';
import { FAKE_DES, fakeDesGuest, fakeDesMemory } from './fixtures/fake-des.js';
import { DES_STATS, desState, readDesRaw } from './source.js';

describe("the Demon's Souls pack", () => {
    /* not a budget: the sdk's check parses some 1,800 items and 3,500 slots, 0.4 s here and several
     * seconds in a loaded full check (testing.md, "Time under load") */
    it('names only what its catalogue declares', () => expect(checkCatalogue(desPack.catalogue)).toEqual([]), 60_000);

    it('DES-03: still lists the counters the state leaves out, so the app draws them not tracked', () => {
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest()));
        if (!raw) throw new Error('no read');
        const state = desState(raw, 1, new Set(['souls', 'hp']));
        const listed = desPack.catalogue.inventoryLayouts.flatMap(l =>
            l.kind === 'counters' ? layoutCounterIds(l, state) : [],
        );
        expect(listed).toEqual(expect.arrayContaining(['mp', 'stamina', 'vitality', 'luck']));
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
        expect(item(/^\*\*Loading screens/)).toMatch(/read as play/);
        expect(item(/^\*\*The in-game menu/)).toMatch(/reads as play/);
        expect(item(/^\*\*Most maps/)).toMatch(/\(untested/);
        expect(item(/^\*\*Some ground still hides/)).toMatch(/Valley of Defilement/);
        expect(item(/^\*\*The Nexus's map/)).toMatch(/only/);
        expect(item(/^\*\*Items left in storage/)).toMatch(/aren't shown/);
        expect(item(/^\*\*Most item names/)).toMatch(/\(untested\)/);
        expect(item(/^\*\*Demons beaten/)).toMatch(/\(untested\)/);
        expect(item(/^\*\*Treasure pins/)).toMatch(/\(untested/);
        expect(item(/^\*\*A treasure too heavy/)).toMatch(/marked collected/);
        expect(item(/^\*\*Archstone pins/)).toMatch(/\(untested/);
        expect(item(/^\*\*Ways through/)).toMatch(/\(untested/);
        expect(item(/^\*\*Opened, but shut again/)).toMatch(/its lever opens it for good/);
        expect(item(/^\*\*People met are forgotten/)).toMatch(/restarts/);
        expect(item(/^\*\*Most people/)).toMatch(/\(untested\)/);
        expect(item(/^\*\*At the seam of two parts/)).toMatch(/don't show/);
        expect(item(/^\*\*Enemies' dots/)).toMatch(/dragons/);
        expect(item(/^\*\*The painted maps/)).toMatch(/\(untested in play\)[\s\S]*the outline is easier to read/);
        expect(item(/^\*\*Shaded by height/)).toMatch(/lower ground can show/);
        expect(item(/^\*\*Some edges on the Map/)).toMatch(/isn't a promise that an edge is safe[\s\S]*\(untested/);
        expect(item(/^\*\*"Ready for level 13"/)).toMatch(/untested in play[\s\S]*Monumental/);
        expect(item(/^\*\*Every stat at 99/)).toMatch(/not tracked/);
        expect(item(/^\*\*Enemies in Ref/)).toMatch(/untested in play[\s\S]*Black phantoms/);
        expect(item(/^\*\*A demon's fight begun/)).toMatch(/untested but for Phalanx's/);
        expect(item(/^\*\*Missions/)).toMatch(/\(untested in play\)[\s\S]*just past Phalanx/);
        expect(item(/^\*\*A side quest's last tick/)).toMatch(/back in the Nexus/);
        expect(items).toHaveLength(26);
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
    const state = (
        locationId: string,
        counters?: Record<string, number>,
        phase: GameState['phase'] = 'in_stage',
        flags: Record<string, boolean> = {},
    ) => ({
        phase,
        provenance: { source: 'ram' as const, asOf: 1 },
        locationId,
        position: null,
        objectives: {},
        flags,
        ...(counters ? { counters } : {}),
    });
    it('names the area, then what the state holds', () =>
        expect(desPack.describeState?.(state('tutorial-1', { soulLevel: 12, souls: 830, hp: 300, hpMax: 410 }))).toEqual([
            'In Tutorial, part 1',
            'Soul level 12',
            '830 souls',
            '300/410 HP',
        ]));
    it('DES-38: tells the AI how far off the next level is', () =>
        expect(desPack.describeState?.(state('the-nexus', { soulLevel: 12, souls: 830, expStep: 1039, expToNext: 209 }))).toEqual([
            'In The Nexus',
            'Soul level 12',
            '830 souls',
            'The next soul level costs 1039 souls, 209 more than held',
        ]));
    it('DES-38: tells the AI when the souls held are enough', () =>
        expect(desPack.describeState?.(state('the-nexus', { souls: 1400, expStep: 1039, expToNext: 0 }))).toContain('The next soul level costs 1039 souls, already held'));
    it('DES-48: tells the AI when no level is left to buy, and not while the souls are unread', () => {
        expect(desPack.describeState?.(state('the-nexus', { soulLevel: 712, expToNext: 0 }))).toContain('Every stat is at its most: no soul level is left to buy');
        expect(desPack.describeState?.(state('the-nexus', { soulLevel: 12, expStep: 1039 }))).toEqual(['In The Nexus', 'Soul level 12', 'The next soul level costs 1039 souls']);
    });
    it('names the Nexus once', () => expect(desPack.describeState?.(state('the-nexus'))).toEqual(['In The Nexus']));
    it('DES-02: names a world as the HUD writes it, once for the AI', () =>
        expect(desPack.describeState?.(state('shrine-of-storms-2'))).toEqual(['In Shrine of Storms, part 2']));
    it('says when the area is one the pack cannot name yet', () =>
        expect(desPack.describeState?.(state('elsewhere'))).toEqual(['In an area not tracked yet']));
    it('says the title outside a world', () =>
        expect(desPack.describeState?.(state('menus', undefined, 'title'))).toEqual(['At the title screen']));
    it.each([
        ['cutscene', 'A cutscene is playing'],
        ['loading', 'Another area is loading'],
    ] as const)('DES-15: says when the phase is %s', (phase, line) =>
        expect(desPack.describeState?.(state('tutorial-1', undefined, phase))).toEqual(['In Tutorial, part 1', line]));
    it('DES-07: names the rings worn, from the state the source decodes', () => {
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ area: 0x01000000, rings: [113, 100] })));
        if (!raw) throw new Error('no read');
        expect(desPack.describeState?.(desState(raw, 1, new Set(['equipment'])))).toEqual([
            'In The Nexus',
            'Wearing Cling Ring and Ring of Great Strength',
        ]);
    });
    it('says no ring is worn when both slots are empty', () => {
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ area: 0x01000000 })));
        if (!raw) throw new Error('no read');
        expect(desPack.describeState?.(desState(raw, 1, new Set(['equipment'])))).toEqual([
            'In The Nexus',
            'Wearing no ring',
        ]);
    });
    it('DES-07: names a worn ring the catalogue lacks by its id', () =>
        expect(
            desPack.describeState?.(state('the-nexus', { 'worn-ring1': 122 }, 'in_stage', { 'rings-worn-read': true })),
        ).toEqual(['In The Nexus', 'Wearing ring #122']));
    it('says nothing of rings while they are not read', () =>
        expect(desPack.describeState?.(state('the-nexus'))).toEqual(['In The Nexus']));
    it('throws on a place it lacks', () => expect(() => desPack.describeState?.(state('nowhere'))).toThrow(/no place/));
});

describe('the item grids', () => {
    it('gives every item one category and one id', () => {
        const ids = desPack.catalogue.items.map(i => i.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(new Set(desPack.catalogue.items.map(i => i.category))).toEqual(
            new Set(['rings', 'keys', 'weapons', 'ammo', 'armour', 'consumables', 'materials']),
        );
    });
});

describe('places', () => {
    it('lists Menus, the Nexus, each block of the Tutorial and the five worlds, and Elsewhere, each once', () =>
        expect([...DES_PLACES.keys()]).toEqual([
            'menus',
            'the-nexus',
            ...['tutorial-1', 'tutorial-2', 'tutorial-3'],
            ...['boletarian-palace-1', 'boletarian-palace-2', 'boletarian-palace-3', 'boletarian-palace-4'],
            ...['shrine-of-storms-1', 'shrine-of-storms-2', 'shrine-of-storms-3'],
            ...['tower-of-latria-1', 'tower-of-latria-2', 'tower-of-latria-3'],
            ...['valley-of-defilement-1', 'valley-of-defilement-2', 'valley-of-defilement-3'],
            ...['stonefang-tunnel-1', 'stonefang-tunnel-2', 'stonefang-tunnel-3'],
            'elsewhere',
        ]));
});

/* the app draws a place's map only where the registry has the place */
it('DES-21: the registry lists every place a state can name, by its name', () => {
    const file = path.resolve(__dirname, '../registry/games/demons-souls/manifest.json');
    const { locations } = z.object({ locations: z.record(z.object({ name: z.string() })) }).parse(JSON.parse(fs.readFileSync(file, 'utf8')));
    expect(Object.entries(locations).map(([id, { name }]) => ({ id, name }))).toEqual([...DES_PLACES.values()].map(({ id, name }) => ({ id, name })));
});

describe('DES-08, DES-09: the gear grids', () => {
    /* the own save as run ds30 read it: the Broadsword and Short Spear in the right hands, the
     * Soldier's Shield in the left, the Bolts readied, the Plate set worn; a spare Long Sword+3 */
    const ownState = (f: Parameters<typeof fakeDesGuest>[0] = {}) => {
        const raw = readDesRaw(
            fakeDesMemory(
                fakeDesGuest({
                    area: 0x08000000,
                    weapons: [150800, 20100, 100300, 70000, NO_ITEM, 170000],
                    armour: [100600, 200600, 300600, 400600],
                    records: [
                        [CATEGORY.weapon, 150800, 1],
                        [CATEGORY.weapon, 20100, 1],
                        [CATEGORY.weapon, 100300, 1],
                        [CATEGORY.weapon, 70000, 1],
                        [CATEGORY.weapon, 20203, 1],
                        [CATEGORY.weapon, 170000, 20],
                        [CATEGORY.armour, 100600, 1],
                        [CATEGORY.armour, 200600, 1],
                        [CATEGORY.armour, 300600, 1],
                        [CATEGORY.armour, 400600, 1],
                        [CATEGORY.goods, 1000, 9],
                    ],
                    ...f,
                }),
            ),
        );
        if (!raw) throw new Error('no read');
        return desState(raw, 1);
    };
    const grid = (id: string) => {
        const layout = desPack.catalogue.inventoryLayouts.find(l => l.id === id);
        if (layout?.kind !== 'slotGrid') throw new Error(`no grid ${id}`);
        return layout;
    };
    /* the slots a grid draws: those whose condition isn't unmet */
    const drawn = (id: string, state: GameState) =>
        grid(id)
            .slots.filter(s => typeof s === 'string' || !('when' in s) || evaluate(s.when, state) !== 'unmet')
            .map(s => (typeof s === 'string' ? s : 'id' in s ? s.id : s.chain[0]));
    const label = (id: string) => desPack.catalogue.items.find(i => i.id === id)?.label;

    /* a layout of counters as its cards: the value's words over the label */
    const cards = (id: string, state: GameState) => {
        const layout = desPack.catalogue.inventoryLayouts.find(l => l.id === id);
        if (layout?.kind !== 'counters') throw new Error(`no cards ${id}`);
        return layoutCounterIds(layout, state).map(c => {
            const counter = desPack.catalogue.counters.find(k => k.id === c);
            return `${counter?.label}: ${counter && getCounterView(counter, state)?.text}`;
        });
    };
    const WORN = ['in-hand', 'armour-worn', 'rings-worn'];
    const GRIDS = desPack.catalogue.inventoryLayouts.flatMap(l => (l.kind === 'slotGrid' ? [l.id] : []));

    it('draws under In Hand, Armour Worn and Rings Worn what each slot holds, a weapon once with its level, and no empty slot', () => {
        const state = ownState({ weapons: [150800, 20203, 100300, 70000, NO_ITEM, 170000], armour: [100600, 200600, 301500, 400600], rings: [113, NO_ITEM] });
        expect(cards('in-hand', state)).toEqual(["Left Hand 1: Soldier's Shield", 'Right Hand 1: Long Sword+3', 'Right Hand 2: Short Spear', 'Bolts: Bolt']);
        expect(cards('armour-worn', state)).toEqual(['Helmet: Plate Helmet', 'Chest: Coat of Plate', 'Leggings: Plate Leggings']);
        expect(cards('rings-worn', state)).toEqual(['Ring 1: Cling Ring']);
    });

    it('DES-07, DES-09: draws every slot under its own label, and an item the pack can\'t name by its id', () => {
        const state = ownState({ weapons: [150800, 20203, 150200, 70000, 160000, 170000], armour: [100600, 200600, 300600, 400600], rings: [113, 999] });
        const named = (list: readonly DesGear[], id: number) => {
            const name = list.find(([n]) => n === id)?.[1];
            if (!name) throw new Error(`no name for ${id}`);
            return name;
        };
        expect(cards('in-hand', state)).toEqual([
            "Left Hand 1: Soldier's Shield",
            'Right Hand 1: Long Sword+3',
            `Left Hand 2: ${named(DES_WEAPONS, 150200)}`,
            'Right Hand 2: Short Spear',
            `Arrows: ${named(DES_AMMO, 160000)}`,
            'Bolts: Bolt',
        ]);
        expect(cards('armour-worn', state)).toEqual([
            'Helmet: Plate Helmet',
            'Chest: Coat of Plate',
            `Gauntlets: ${named(DES_ARMOUR, 300600)}`,
            'Leggings: Plate Leggings',
        ]);
        expect(cards('rings-worn', state)).toEqual(['Ring 1: Cling Ring', 'Ring 2: 999']);
        expect(cards('in-hand', ownState({ weapons: [21101, 100300, 100300, 100300, NO_ITEM, NO_ITEM] }))).toEqual(['Left Hand 1: 21101']);
    });

    /* the worn cards only: the app draws a grid's slot whose condition it can't tell, so the grids rest on every
     * state listing the inventory (the next test) */
    it('draws nothing worn where the state lacks it: unread, not every weapon there is', () => {
        const bare: GameState = { phase: 'in_stage', provenance: { source: 'ram', asOf: 1 }, locationId: 'the-nexus', position: null, objectives: {}, flags: {} };
        for (const id of WORN) expect(cards(id, bare), id).toEqual([]);
    });

    it.each<[string, Parameters<typeof fakeDesGuest>[0]]>([
        ['at the title', { area: 0xffffffff }],
        ['before the inventory is set up', { pointers: [[FAKE_DES.PGD_AT + INVENTORY_RECORDS, 0]] }],
        ['while a world loads', { loading: true }],
        ['with an empty inventory and nothing worn', { weapons: [100300, 100300, 100300, 100300, NO_ITEM, NO_ITEM], armour: [101700, 201700, 301500, 401500], records: [] }],
    ])('names nothing the player does not have %s', (when, f) => {
        const state = ownState(f);
        const loading = when === 'while a world loads';
        expect(GRIDS).toEqual(['consumables', 'materials', 'keys', 'weapons', 'ammo', 'armour', 'rings']);
        const names = [...GRIDS.flatMap(id => drawn(id, state)), ...WORN.flatMap(id => cards(id, state))];
        /* a load keeps what the player has */
        expect(names).toHaveLength(loading ? 10 + 8 : 0);
    });

    it('DES-06: draws only the rings and key items carried', () => {
        const state = ownState({ records: [[CATEGORY.ring, 113, 1], [CATEGORY.goods, 99, 1]] });
        expect(drawn('rings', state).map(label)).toEqual(['Cling Ring']);
        expect(drawn('keys', state).map(label)).toEqual(['Augite of Souls']);
    });

    it('DES-26: shows no counter twice: the soul level and the souls head the page', () => {
        const top = (desPack.catalogue.counterRow ?? []).flatMap(c => (c.kind === 'count' ? [c.counter] : []));
        const all = [...top, ...desPack.catalogue.inventoryLayouts.flatMap(l => (l.kind === 'counters' ? l.counters : []))];
        expect(top).toEqual(['soulLevel', 'souls']);
        expect(all.filter((id, i) => all.indexOf(id) !== i)).toEqual([]);
    });

    it('DES-38: says with HP what the next level costs, and leaves how many more souls it takes to the level bar', () => {
        const label = (id: string) => desPack.catalogue.counters.find(c => c.id === id)?.label;
        expect((desPack.catalogue.counterRow ?? []).map(c => c.label)).toEqual(['Soul Level', 'Souls']);
        expect(cards('character', ownState())).toContain('Next level costs: 1660');
        expect(label('expToNext')).toBe('Souls to next level');
    });
    it('DES-48: names the counters of the level bar', () => {
        expect(desPack.catalogue.levelProgress).toEqual({ toNext: 'expToNext', step: 'expStep', level: 'soulLevel' });
    });

    it('DES-26: gives each of the eight stats its number, as a real read does', () => {
        const state = ownState({ stats: [15, 11, 13, 14, 12, 9, 10, 16] });
        expect(cards('stats', state)).toEqual(['Vitality: 15', 'Intelligence: 11', 'Endurance: 13', 'Strength: 14', 'Dexterity: 12', 'Magic: 9', 'Faith: 10', 'Luck: 16']);
        expect(cards('stats', state)).toHaveLength(DES_STATS.length);
    });

    it('draws under Weapons, Ammunition, Armour and Consumables what is carried, worn or not', () => {
        const state = ownState();
        expect(drawn('weapons', state).map(label)).toEqual(['Broadsword', 'Long Sword+3', 'Short Spear', "Soldier's Shield"]);
        expect(drawn('ammo', state).map(label)).toEqual(['Bolt']);
        expect(drawn('armour', state)).toHaveLength(4);
        expect(drawn('consumables', state).map(label)).toEqual(['Crescent Moon Grass']);
        expect(drawn('materials', state)).toEqual([]);
    });

    it('shows how many of a counted item is carried on its slot', () => {
        const grass = desPack.catalogue.items.find(i => i.id === 'consumable-1000');
        expect(grass?.count).toBeDefined();
        expect(ownState().counters?.[grass?.count ?? '']).toBe(9);
    });

    /* how far the save has got comes after all this, and is facts.test.ts's */
    const saidOf = (state: GameState) => desPack.describeState?.(state).filter(line => !describeSave(state, desPack.catalogue).includes(line));
    const TENDENCY_LINE = 'World Tendency: Boletarian Palace Neutral, Stonefang Tunnel Neutral, Tower of Latria Neutral, Shrine of Storms Neutral, Valley of Defilement Neutral';
    it('tells the AI what is in hand and the armour worn, by name', () =>
        expect(saidOf(ownState())).toEqual([
            'In Tutorial, part 1',
            'Soul level 15',
            '4321 souls',
            'The next soul level costs 1660 souls',
            '480/520 HP',
            TENDENCY_LINE,
            "In hand: Soldier's Shield (Left Hand 1), Broadsword (Right Hand 1), Short Spear (Right Hand 2), Bolt (Bolts)",
            'Armour: Plate Helmet, Coat of Plate, Plate Gauntlets, Plate Leggings',
            'Wearing no ring',
        ]));

    it('tells the AI of empty hands and no armour', () =>
        expect(
            saidOf(
                ownState({ weapons: [100300, 100300, 100300, 100300, NO_ITEM, NO_ITEM], armour: [101700, 201700, 301500, 401500] }),
            ),
        ).toEqual(['In Tutorial, part 1', 'Soul level 15', '4321 souls', 'The next soul level costs 1660 souls', '480/520 HP', TENDENCY_LINE, 'Nothing in hand', 'No armour', 'Wearing no ring']));

    it('names to the AI a worn weapon or armour the catalogue lacks by its id', () =>
        expect(
            saidOf(ownState({ weapons: [21101, 100300, 100300, 100300, NO_ITEM, NO_ITEM], armour: [190000, 201700, 301500, 401500] })),
        ).toEqual(['In Tutorial, part 1', 'Soul level 15', '4321 souls', 'The next soul level costs 1660 souls', '480/520 HP', TENDENCY_LINE, 'In hand: weapon #21101 (Left Hand 1)', 'Armour: armour #190000', 'Wearing no ring']));

    it('says nothing of the hands, the armour or the rings while the gear is not read', () =>
        expect(saidOf(ownState({ pointers: [[FAKE_DES.PGD_AT + INVENTORY_RECORDS, 0]] }))).toEqual([
            'In Tutorial, part 1',
            'Soul level 15',
            '4321 souls',
            'The next soul level costs 1660 souls',
            '480/520 HP',
            TENDENCY_LINE,
        ]));

    it('DES-17: shows each world’s tendency in words, and none at the title', () => {
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest({ tendency: [0, [0, 200, 120, 0, -120, -200, 0]] })));
        if (!raw) throw new Error('no read');
        const shown = (state: GameState) => {
            const layout = desPack.catalogue.inventoryLayouts.find(l => l.id === 'world-tendency');
            if (layout?.kind !== 'counters') throw new Error('no World Tendency');
            return layoutCounterIds(layout, state).map(id => {
                const counter = desPack.catalogue.counters.find(c => c.id === id);
                return `${counter?.label}: ${counter && getCounterView(counter, state)?.text}`;
            });
        };
        expect(shown(desState(raw, 1))).toEqual([
            'Boletarian Palace: Pure White', 'Stonefang Tunnel: Pure Black', 'Tower of Latria: Neutral', 'Shrine of Storms: White', 'Valley of Defilement: Black',
        ]);
        expect(shown(desState({ kind: 'title' }, 1))).toEqual([]);
    });

    it.each(['found', 'left'] as const)('DES-17: a world’s line isn’t held back as a name not yet seen at level "%s", nor the AI’s', level => {
        const raw = readDesRaw(fakeDesMemory(fakeDesGuest()));
        if (!raw) throw new Error('no read');
        const state = desState(raw, 1);
        const catalogue = desPack.catalogue;
        const names = unseenNames({ catalogue, state, ctx: createEvaluationContext(catalogue, state), level, isRevealed: () => false, unvisitedAreas: [...DES_PLACES.values()].map(p => p.name) });
        const unseen = namesMatcher(names);
        expect(unseen('Into the Tower of Latria')).toBe(true);
        expect(catalogue.counters.filter(c => c.id.endsWith('Tendency') && unseen(c.label)).map(c => c.label)).toEqual([]);
        const line = desPack.describeState?.(state).find(l => l.startsWith('World Tendency')) ?? '';
        expect(line).toContain('Valley of Defilement Neutral');
        expect(unseen(line)).toBe(false);
    });

    it('DES-23, DES-25, DES-32: shows the treasures, the archstones and the ways through until the player hides them', () =>
        expect(desPack.catalogue.pinCategories).toEqual([
            { id: 'treasures', label: 'Treasures', shownByDefault: true, icon: 'bonus', doneWord: 'Collected' },
            { id: 'archstones', label: 'Archstones', shownByDefault: true, icon: 'exit' },
            { id: 'doors', label: 'Doors', shownByDefault: true, icon: 'door' },
            { id: 'fog-gates', label: 'Fog Gates', shownByDefault: true, icon: 'powerup' },
            { id: 'levers', label: 'Levers', shownByDefault: true, icon: 'switch', doneWord: 'Activated' },
            { id: 'climbs', label: 'Lifts & Ladders', shownByDefault: true, icon: 'ammo' },
            /* DES-60 */
            { id: 'people', label: 'People', shownByDefault: true, icon: 'npc' },
        ]));
});
