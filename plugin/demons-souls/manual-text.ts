import type { ReferenceRow } from '@gameslate/sdk';

/*
 * The Ref page's manual text for Demon's Souls (the PS3 original, not the 2020 remake), in our own
 * words from guides that agree (the commit names them). When each entry shows is manual.ts's call.
 * Game text (dialogue, item descriptions) is never quoted here (data-licensing.md).
 */

/** The story's parts: the opening, then the palace's first demon and each other world's first. */
export type DesStoryStage = 'fog' | 'palace' | 'stonefang' | 'latria' | 'shrine' | 'valley';

/** The demons the manual names, each by its world and part (the archstone it guards). */
export type DesBoss =
    | 'phalanx'
    | 'tower-knight'
    | 'penetrator'
    | 'armor-spider'
    | 'flamelurker'
    | 'dragon-god'
    | 'fools-idol'
    | 'maneater'
    | 'old-monk'
    | 'adjudicator'
    | 'old-hero'
    | 'storm-king'
    | 'leechmonger'
    | 'dirty-colossus'
    | 'maiden-astraea';

export interface DesText {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

export interface DesStoryText {
    readonly title: string;
    readonly summary: string;
    readonly notes: readonly string[];
}

export interface DesPerson {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly where: string;
    readonly notes?: readonly string[];
    /** the part of the story they are first met in: named once it opens */
    readonly metIn: DesStoryStage;
}

export interface DesBossText {
    readonly title: string;
    readonly summary: string;
    readonly where: string;
    readonly notes?: readonly string[];
}

export interface DesHowTo {
    readonly id: string;
    readonly title: string;
    readonly summary?: string;
    readonly rows?: readonly ReferenceRow[];
    readonly notes?: readonly string[];
}

export const DES_BACKSTORY: readonly DesText[] = [
    {
        id: 'fog',
        title: 'Boletaria under the fog',
        summary: 'Why the kingdom is walled off, and who brought it on.',
        notes: [
            'Most of what attacks you was human once. Demons have eaten these people’s souls, and a person left without one becomes a husk that attacks anyone still living.',
            'The blame lies with Boletaria’s king, Allant. He revived the Soul Arts, the magic of souls, and that roused the Old One; its fog now cuts the kingdom off from the world outside.',
        ],
    },
    {
        id: 'old-one',
        title: 'The Old One’s sleep',
        summary: 'All of this has happened once before.',
        notes: [
            'The Monumental in the Nexus is one of the very few left from the last time the Soul Arts were misused, when fog and demons took half the world before the Old One was put back to sleep.',
        ],
    },
];

export const DES_STORY: Readonly<Record<DesStoryStage, DesStoryText>> = {
    fog: {
        title: 'Into the fog',
        summary: 'The Nexus, a hall between worlds, is where every life restarts.',
        notes: [
            'Its archstones lead to five worlds, but at first only the Boletarian Palace will take you.',
            'However the tutorial goes, it finishes with your death, and you come round in the Nexus with the Maiden in Black beside you.',
        ],
    },
    palace: {
        title: 'The way to the other worlds',
        summary: 'With the palace’s first demon down, the other four archstones open.',
        notes: [
            'The Boletarian Palace is the king’s own seat, and demons have overrun it.',
            'Back in the Nexus, the Maiden sends you up to the Monumental, who explains what happened long ago and asks you to help quiet the Old One again.',
            'After that the four sealed archstones come loose, and you may visit the worlds in any order.',
            'From here on the Maiden will turn your souls into soul levels.',
        ],
    },
    stonefang: {
        title: 'Into Stonefang Tunnel',
        summary: 'The kingdom’s mines, where soulless miners still dig.',
        notes: ['Its miners have lost their souls but not their work. Many dig on until you hit them; those with picks come for you.'],
    },
    latria: {
        title: 'Into the Tower of Latria',
        summary: 'A prison tower beyond Boletaria’s borders, full of captives.',
        notes: ['Its jailers are monsters, and its cells are full.'],
    },
    shrine: {
        title: 'Into the Shrine of Storms',
        summary: 'An island of tombs and ruins where the dead have risen.',
        notes: [],
    },
    valley: {
        title: 'Into the Valley of Defilement',
        summary: 'A poisoned swamp of plague and outcasts.',
        notes: ['Expect poison and plague underfoot. Its people live in squalor at the bottom of the kingdom.'],
    },
};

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
        where: 'The Nexus, sitting before the Boletarian Palace archstone',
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
        where: 'Stonefang Tunnel, the first part (2-1), at the foot of the moving platform',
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
];

export const DES_BOSS_TEXT: Readonly<Record<DesBoss, DesBossText>> = {
    phalanx: {
        title: 'Phalanx',
        summary: 'A hulking demon walled in by a crowd of armoured spearmen.',
        where: 'Boletarian Palace, the first part (1-1)',
        notes: ['Fire works well on both the demon and its guards.'],
    },
    'tower-knight': {
        title: 'Tower Knight',
        summary: 'The palace’s second demon; it leaves the Iron Demon’s Soul.',
        where: 'Boletarian Palace, 1-2',
    },
    penetrator: {
        title: 'Penetrator',
        summary: 'The palace’s third demon; it leaves the Silver Demon’s Soul.',
        where: 'Boletarian Palace, 1-3',
    },
    'armor-spider': {
        title: 'Armor Spider',
        summary: 'The tunnels’ first demon; it leaves the Hard Demon’s Soul.',
        where: 'Stonefang Tunnel, the first part (2-1)',
    },
    flamelurker: {
        title: 'Flamelurker',
        summary: 'A demon wreathed in flame, deep in the mines.',
        where: 'Stonefang Tunnel, 2-2',
    },
    'dragon-god': {
        title: 'Dragon God',
        summary: 'A towering god at the tunnels’ far end; it leaves the Dragon Demon’s Soul.',
        where: 'Stonefang Tunnel, 2-3',
    },
    'fools-idol': {
        title: 'Fool’s Idol',
        summary: 'A demon holding the tower’s first stretch; it leaves the Doll Demon’s Soul.',
        where: 'Tower of Latria, the first part (3-1)',
    },
    maneater: {
        title: 'Maneater',
        summary: 'The tower’s second demon; it leaves the Mixed Demon’s Soul.',
        where: 'Tower of Latria, 3-2',
    },
    'old-monk': {
        title: 'Old Monk',
        summary: 'The tower’s last demon; it leaves the Yellow Demon’s Soul.',
        where: 'Tower of Latria, 3-3',
    },
    adjudicator: {
        title: 'Adjudicator',
        summary: 'A vast cleaver-wielding demon with a bird nesting on its head.',
        where: 'Shrine of Storms, the first part (4-1)',
        notes: ['Magic hurts it, and the bird on its head is the weak spot.'],
    },
    'old-hero': {
        title: 'Old Hero',
        summary: 'A blind demon that notices you only when you move.',
        where: 'Shrine of Storms, 4-2',
    },
    'storm-king': {
        title: 'Storm King',
        summary: 'A huge winged beast ruling the island’s skies; it leaves the Storm Demon’s Soul.',
        where: 'Shrine of Storms, 4-3',
    },
    leechmonger: {
        title: 'Leechmonger',
        summary: 'The valley’s first demon; it leaves the Wriggling Demon’s Soul.',
        where: 'Valley of Defilement, the first part (5-1)',
        notes: ['Fire does well against the valley’s demons.'],
    },
    'dirty-colossus': {
        title: 'Dirty Colossus',
        summary: 'A hulking giant of the swamp; it leaves the Eroded Demon’s Soul.',
        where: 'Valley of Defilement, 5-2',
        notes: ['Fire does well against the valley’s demons.'],
    },
    'maiden-astraea': {
        title: 'Maiden Astraea',
        summary: 'The last demon of the valley; it leaves the Pureblood Demon’s Soul.',
        where: 'Valley of Defilement, 5-3',
    },
};

export const DES_HOW_TO_PLAY: readonly DesHowTo[] = [
    {
        id: 'moving',
        title: 'Getting around',
        rows: [
            { label: 'Left stick', detail: 'Move your character.', buttons: ['L3'], short: 'Move' },
            { label: 'Right stick', detail: 'Turn the camera.', buttons: ['R3'], short: 'Turn the camera' },
            { label: 'Circle, tapped', detail: 'Hop back.', buttons: ['Circle'], short: 'Hop back' },
            { label: 'Circle, tapped while steering', detail: 'Roll.', buttons: ['Circle'], when: ['with a direction'], short: 'Roll' },
            { label: 'Circle, held while moving', detail: 'Sprint.', buttons: ['Circle'], when: ['held', 'with a direction'], short: 'Sprint' },
        ],
    },
    {
        id: 'fighting',
        title: 'Fighting',
        rows: [
            { label: 'R1', detail: 'Attack with the weapon in your right hand.', buttons: ['R1'], short: 'Attack' },
            { label: 'R1, straight after a parry', detail: 'Riposte.', buttons: ['R1'], short: 'Riposte, after a parry' },
            { label: 'R2', detail: 'Make a strong attack with that weapon.', buttons: ['R2'], short: 'Strong attack' },
            { label: 'L1, with a shield', detail: 'Guard.', buttons: ['L1'], short: 'Guard' },
            { label: 'L1, with a small weapon', detail: 'Attack with it in your left hand.', buttons: ['L1'], short: 'Left-hand attack' },
            { label: 'L2', detail: 'Parry.', buttons: ['L2'], short: 'Parry' },
            { label: 'R3', detail: 'Press the right stick in to lock onto a target, and again to let go.', buttons: ['R3'], when: ['pressed in'], short: 'Lock on' },
            { label: 'Triangle', detail: 'Hold your right-hand weapon in both hands for extra punch.', buttons: ['Triangle'], short: 'Two-hand your weapon' },
        ],
    },
    {
        id: 'bows',
        title: 'Shooting',
        rows: [
            { label: 'L1', detail: 'With a bow held in both hands, switch to aiming.', buttons: ['L1'], short: 'Aim a bow' },
            { label: 'R1', detail: 'Draw and loose an arrow.', buttons: ['R1'], short: 'Shoot an arrow' },
        ],
    },
    {
        id: 'items',
        title: 'Items and people',
        rows: [
            { label: 'Square', detail: 'Use the item shown on screen.', buttons: ['Square'], short: 'Use the item shown' },
            { label: 'Cross, by a person', detail: 'Talk.', buttons: ['Cross'], when: ['at the right spot'], short: 'Talk' },
            { label: 'Cross, at a door or chest', detail: 'Open it.', buttons: ['Cross'], when: ['at the right spot'], short: 'Open doors and chests' },
            { label: 'Cross, by something to take', detail: 'Pick it up.', buttons: ['Cross'], when: ['at the right spot'], short: 'Pick up' },
        ],
    },
    {
        id: 'stamina',
        title: 'Stamina',
        summary: 'Most actions drain your stamina; guard with too little and your guard breaks.',
    },
    {
        id: 'souls',
        title: 'Souls',
        summary: 'Souls are both your experience and your money.',
        notes: [
            'A death drops every soul you carry in a bloodstain on the spot.',
            'Reach that stain and touch it to recover them; die on the way and they are lost.',
            'Spend souls on levels, gear, repairs and upgrades.',
        ],
    },
    {
        id: 'forms',
        title: 'Body and soul',
        summary: 'Dying in body form leaves you a soul with far less health.',
        notes: [
            'A soul has about half your health, though it hits a little harder.',
            'Your body comes back when you beat a world’s demon, or when you use a Stone of Ephemeral Eyes.',
        ],
    },
    {
        id: 'nexus',
        title: 'The Nexus and archstones',
        summary: 'The Nexus is your hub; archstones carry you between it and the worlds.',
        notes: [
            'Beating a world’s demon sets up an archstone where it fell, so you can start from that point next time.',
            'In the Nexus, someone stores your things, someone repairs your gear, and the Maiden turns souls into levels.',
        ],
    },
    {
        id: 'world-tendency',
        title: 'World tendency',
        summary: 'Each world leans white or black, which changes its difficulty and rewards.',
        notes: [
            'Dying in body form pushes a world toward black. Beating its demons pushes it toward white.',
            'Toward black, enemies are tougher, hold more souls and drop rarer things. Toward white, they are weaker, hold fewer souls and drop more healing.',
            'At either extreme, events and places open that stay shut otherwise.',
        ],
    },
    {
        id: 'character-tendency',
        title: 'Character tendency',
        summary: 'Your own white or black leaning, carried across the whole game.',
        notes: [
            'Killing harmless people you meet, such as a merchant, pushes you toward black.',
        ],
    },
];
