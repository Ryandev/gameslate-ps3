import type { DesBoss } from './manual-text.js';

/*
 * What Ref tells of each demon, on its own page and in the list of enemies alike: what the player meets, where, how to beat it and the soul it
 * leaves. In our own words, checked with the written guides.
 */

export interface DesBossText {
    readonly title: string;
    readonly summary: string;
    readonly where: string;
    /** how to beat it: names no enemy, person or place (enemies.test.ts), as the list may show it where they aren't known */
    readonly tip: string;
    /** the soul it leaves, as the game names it */
    readonly soul: string;
}

export const DES_BOSS_TEXT: Readonly<Record<DesBoss, DesBossText>> = {
    phalanx: {
        title: 'Phalanx',
        summary: 'A hulking demon walled in by a crowd of armoured spearmen.',
        where: 'Boletarian Palace, the first part (1-1)',
        tip: 'The shield-bearers stuck to it are what hurts you. Fire kills them quickest, and so does a blow from behind, where no shield covers them. The pillars are the place to heal.',
        soul: 'Lead Demon’s Soul',
    },
    'tower-knight': {
        title: 'Tower Knight',
        summary: 'A giant in plate, his shield as wide as a gate, with crossbowmen on the walls above.',
        where: 'Boletarian Palace, 1-2',
        tip: 'The head takes the most harm, but a sword cannot reach it until the giant is down. Once the crossbowmen on the walls are dead, you can work at its heels from behind until it drops.',
        soul: 'Iron Demon’s Soul',
    },
    penetrator: {
        title: 'Penetrator',
        summary: 'A tall knight in silver who fights alone, with a sword longer than you are.',
        where: 'Boletarian Palace, 1-3',
        tip: 'Its sword reaches a long way, but it is slow. Keep circling, roll clear of each swing and strike after it, or shoot from across the hall.',
        soul: 'Silver Demon’s Soul',
    },
    'armor-spider': {
        title: 'Armor Spider',
        summary: 'It fills the end of its tunnel, and spits web and fire along it.',
        where: 'Stonefang Tunnel, the first part (2-1)',
        tip: 'Do not rush in. The nooks in the sides of the tunnel shelter you from the fireballs: shoot arrows or magic from one until it falls.',
        soul: 'Hard Demon’s Soul',
    },
    flamelurker: {
        title: 'Flamelurker',
        summary: 'A demon wreathed in flame, deep in the mines, that grows fiercer as it weakens.',
        where: 'Stonefang Tunnel, 2-2',
        tip: 'Hit back only when a charge or a burst of fire has gone past you, never into one. Spells serve you better than steel. Save your healing for the end, when it grows fiercer.',
        soul: 'Red Hot Demon’s Soul',
    },
    'dragon-god': {
        title: 'Dragon God',
        summary: 'It is too big for its hall, and its fists come down on whatever it sees.',
        where: 'Stonefang Tunnel, 2-3',
        tip: 'Your own weapon counts for nothing until the two ballistae have knocked it flat; then go for the chin. Reaching them is the hard part: break the rubble while its eyes are turned away, since it punches at whatever it sees.',
        soul: 'Dragon Demon’s Soul',
    },
    'fools-idol': {
        title: 'Fool’s Idol',
        summary: 'A four-armed figure in a church, who fills it with copies of herself.',
        where: 'Tower of Latria, the first part (3-1)',
        tip: 'Marks on the floor hold you still, so fight from the pillars. When there are several of it, lock on to each: the one with no bar is real. It only stays dead if the prisoner praying for it, outside the hall, died first.',
        soul: 'Doll Demon’s Soul',
    },
    maneater: {
        title: 'Maneater',
        summary: 'A winged beast with a snake for a tail, met on a narrow bridge high up.',
        where: 'Tower of Latria, 3-2',
        tip: 'Stay with the one you have hurt until it is dead, even when a second flies in, as it will once the first is low or has had long enough. The fire in the middle is cover from both, and the tail can be cut off.',
        soul: 'Mixed Demon’s Soul',
    },
    'old-monk': {
        title: 'Old Monk',
        summary: 'He waits in the highest room and calls somebody else to fight for him.',
        where: 'Tower of Latria, 3-3',
        tip: 'You duel someone called up in its place, and online that can be another player, armed as they like. Keep out of reach, roll from whatever is cast at you, and strike when a swing misses.',
        soul: 'Yellow Demon’s Soul',
    },
    adjudicator: {
        title: 'Adjudicator',
        summary: 'A vast cleaver-wielding demon with a bird nesting on its head.',
        where: 'Shrine of Storms, the first part (4-1)',
        tip: 'While it stands, only an arrow or a spell reaches its weak spot, the bird on its crown. Make it fall and a sword will do: it goes over if you keep cutting the gash in its side. Upstairs watch for the tongue, on the ground for the cleaver.',
        soul: 'Swollen Demon’s Soul',
    },
    'old-hero': {
        title: 'Old Hero',
        summary: 'A giant with no eyes, who strikes at the sound of you.',
        where: 'Shrine of Storms, 4-2',
        tip: 'Arrows and spells from well away are the safest way to hurt it. It has no eyes: moving gives you away, running most of all, and the Thief’s Ring hides a slow walk.',
        soul: 'Hero Demon’s Soul',
    },
    'storm-king': {
        title: 'Storm King',
        summary: 'A ray as big as a ship, circling over the cliffs with lesser ones about it.',
        where: 'Shrine of Storms, 4-3',
        tip: 'Stay by the ruined hut: its walls stop the barbs while the great ray flies over, and once it has gone past you can step out and hit it. Better still is the sword planted in the ground here, which cuts things in the air, the lesser rays included.',
        soul: 'Storm Demon’s Soul',
    },
    leechmonger: {
        title: 'Leechmonger',
        summary: 'A mound of leeches that mends itself and throws them in balls.',
        where: 'Valley of Defilement, the first part (5-1)',
        tip: 'Nothing forces you down to it: from the walkway near the entrance a bow or a spell will do, as long as you hurt it quicker than it mends. If you do go down, put turpentine on your weapon and roll clear of the balls of leeches, which cling and slow you.',
        soul: 'Wriggling Demon’s Soul',
    },
    'dirty-colossus': {
        title: 'Dirty Colossus',
        summary: 'A giant of the swamp who sends swarms of flies after you.',
        where: 'Valley of Defilement, 5-2',
        tip: 'Its arms are slow, and a roll at the right time carries you past them; then use what burns, turpentine or firebombs.',
        soul: 'Eroded Demon’s Soul',
    },
    'maiden-astraea': {
        title: 'Maiden Astraea',
        summary: 'The last demon of the valley, who has one knight left to guard her.',
        where: 'Valley of Defilement, 5-3',
        tip: 'Keep to the path: the swamp beside it brings plague. The knight who bars it hits very hard, so dodge first and answer second.',
        soul: 'Pureblood Demon’s Soul',
    },
};
