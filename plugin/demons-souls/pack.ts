import { themeFromSeeds, type Catalogue, type GamePack, type GameState } from '@gameslate/sdk';
import { DES_PLACES } from './places.js';
import { DES_GAME_ID } from './source.js';

const catalogue: Catalogue = {
    items: [],
    counters: [
        { id: 'souls', label: 'Souls' },
        { id: 'soulLevel', label: 'Soul Level' },
        { id: 'hp', label: 'HP', role: 'health', max: 'hpMax' },
        { id: 'hpMax', label: 'Max HP' },
        { id: 'mp', label: 'MP', role: 'magic', max: 'mpMax' },
        { id: 'mpMax', label: 'Max MP' },
        { id: 'stamina', label: 'Stamina', max: 'staminaMax' },
        { id: 'staminaMax', label: 'Max Stamina' },
        { id: 'vitality', label: 'Vitality' },
        { id: 'intelligence', label: 'Intelligence' },
        { id: 'endurance', label: 'Endurance' },
        { id: 'strength', label: 'Strength' },
        { id: 'dexterity', label: 'Dexterity' },
        { id: 'magic', label: 'Magic' },
        { id: 'faith', label: 'Faith' },
        { id: 'luck', label: 'Luck' },
    ],
    flagSets: [],
    counterRow: [
        { kind: 'count', counter: 'soulLevel', label: 'Level' },
        { kind: 'count', counter: 'souls', label: 'Souls' },
    ],
    inventoryLayouts: [
        {
            kind: 'counters',
            id: 'character',
            title: 'Character',
            counters: ['soulLevel', 'souls', 'hp', 'mp', 'stamina'],
            hideMissing: true,
        },
        {
            kind: 'counters',
            id: 'stats',
            title: 'Stats',
            counters: ['vitality', 'intelligence', 'endurance', 'strength', 'dexterity', 'magic', 'faith', 'luck'],
            hideMissing: true,
        },
    ],
    missions: [],
    collectibles: [],
    reference: [],
    chips: [],
    pinRules: [],
};

/** Where the player is, for the AI: the place and its world, then what the state holds. */
function describeState(state: GameState): string[] {
    const c = state.counters ?? {};
    const place = DES_PLACES.get(state.locationId);
    /* every id the source reports is a place's: a miss is a bug */
    if (!place) throw new Error(`demons-souls: no place ${state.locationId}`);
    const where = place.world === place.name ? place.name : `${place.name} (${place.world})`;
    return [
        state.phase === 'title' ? 'At the title screen' : `In ${where}`,
        ...(c['soulLevel'] !== undefined ? [`Soul level ${c['soulLevel']}`] : []),
        ...(c['souls'] !== undefined ? [`${c['souls']} souls`] : []),
        ...(c['hp'] !== undefined && c['hpMax'] !== undefined ? [`${c['hp']}/${c['hpMax']} HP`] : []),
    ];
}

export const desPack: GamePack = {
    id: DES_GAME_ID,
    title: "Demon's Souls",
    /* not measured: no map or position yet (README, Limitations) */
    world: { unitsPerMeter: 1 },
    /* seeds from the title and the Nexus: the black, the souls' pale gold, the stone's greys */
    theme: themeFromSeeds({ base: '#0e0d0c', accent: '#d9b56a', page: ['#d8d2c4', '#8f877a'] }),
    catalogue,
    describeState,
};
