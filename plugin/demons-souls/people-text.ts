import type { DesStoryStage } from './manual-text.js';

/*
 * What Ref tells of the people, in our own words, checked with the written guides. No fate is told, nor who anybody turns out to be.
 */

export interface DesPerson {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly where: string;
    readonly notes?: readonly string[];
    /** the part of the story they are first met in, named once it opens; `errand` for those named as their Side Quest is, once met or begun */
    readonly metIn: DesStoryStage | 'errand';
}

export const DES_PEOPLE: readonly DesPerson[] = [
    {
        id: 'maiden-in-black',
        title: 'The Maiden in Black',
        summary: 'Your guide in the Nexus; she trades souls for levels once the palace’s first demon falls.',
        where: 'The Nexus, wandering the main hall',
        notes: ['She cannot be killed.', 'She will not level you until you have also spoken to the Monumental.'],
        metIn: 'fog',
    },
    {
        id: 'monumental',
        title: 'The Monumental',
        summary: 'Opens the way to the four other worlds once you have heard him out.',
        where: 'The Nexus, its upper level',
        notes: ['The Maiden sends you to him once the palace’s first demon falls.'],
        metIn: 'fog',
    },
    {
        id: 'crestfallen-warrior',
        title: 'Crestfallen Warrior',
        summary: 'A gloomy soul who points the way to the first world.',
        where: 'The Nexus, seated by the archstone to Boletaria’s palace',
        metIn: 'fog',
    },
    {
        id: 'boldwin',
        title: 'Blacksmith Boldwin',
        summary: 'Repairs your gear and upgrades it with the common stones.',
        where: 'The Nexus, beside Stockpile Thomas',
        notes: [
            'He works with Hardstone, Sharpstone and Clearstone. Rarer ores need another smith, met later.',
            'He sells a few weapons, arrows and items too.',
        ],
        metIn: 'fog',
    },
    {
        id: 'thomas',
        title: 'Stockpile Thomas',
        summary: 'Keeps whatever you leave with him, so you can travel light.',
        where: 'The Nexus, beside Blacksmith Boldwin',
        notes: ['Ores left with him still count when a smith upgrades your weapons.'],
        metIn: 'fog',
    },
    {
        id: 'ed',
        title: 'Blacksmith Ed',
        summary: 'Upgrades with any ore and forges special weapons from Demon’s Souls.',
        where: 'Stonefang Tunnel, the first part (2-1), where the moving platform reaches the bottom',
        metIn: 'stonefang',
    },
    {
        id: 'freke',
        title: 'Sage Freke',
        summary: 'Teaches sorcery; some spells cost a Demon’s Soul.',
        where: 'Tower of Latria, the first part (3-1), locked in a cell; later in the Nexus',
        notes: ['Free him and he moves to the Nexus.'],
        metIn: 'latria',
    },
    {
        id: 'urbain',
        title: 'Saint Urbain',
        summary: 'Teaches miracles; some cost a Demon’s Soul.',
        where: 'Shrine of Storms, the second part (4-2), trapped below; later in the Nexus',
        notes: ['Free him and he joins the Nexus, where his followers have been wondering about him.'],
        metIn: 'shrine',
    },
    {
        id: 'ostrava',
        title: 'Ostrava of Boletaria',
        summary: 'A knight on his way to the king, who keeps getting into trouble.',
        where: 'Boletarian Palace, once in each part; in the Nexus after a rescue',
        notes: ['Each rescue earns a gift. Side Quests, in Missions, says where he is next.'],
        metIn: 'errand',
    },
    {
        id: 'biorr',
        title: 'Biorr of the Twin Fangs',
        summary: 'One of the old king’s two best knights, locked up in the palace he served.',
        where: 'Boletarian Palace, the second part (1-2), in the prison; then further on, and in the Nexus',
        notes: ['Freed, he joins two of your fights to come and draws the blows. Mind your own swings: struck, he turns on you.'],
        metIn: 'errand',
    },
    {
        id: 'yuria',
        title: 'Yuria, the Witch',
        summary: 'Teaches the strongest sorcery, which the other teachers look down on.',
        where: 'Boletarian Palace, the third part (1-3), at the top of a tower; later in the Nexus',
        notes: ['Every spell of hers costs a demon’s soul.'],
        metIn: 'errand',
    },
    {
        id: 'blige',
        title: 'Graverobber Blige',
        summary: 'Sells what he finds among the dead, once somebody lets him out.',
        where: 'Shrine of Storms, the first part (4-1), in a cell under the fort; then also at the start of 4-2',
        metIn: 'errand',
    },
    {
        id: 'rydell',
        title: 'Lord Rydell',
        summary: 'A captive who is only a phantom: his body lies elsewhere in the prison.',
        where: 'Tower of Latria, the first part (3-1): a second-floor cell holds him',
        metIn: 'errand',
    },
    {
        id: 'doran',
        title: 'Old King Doran',
        summary: 'Boletaria’s first king, who tests whoever comes for his sword.',
        where: 'Boletarian Palace, the first part (1-1), in the mausoleum',
        notes: ['You needn’t kill him: hurt him enough, and he lets you take the sword.'],
        metIn: 'errand',
    },
];
