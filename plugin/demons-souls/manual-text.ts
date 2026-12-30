import type { ReferenceRow } from '@mabelguide/sdk';

/*
 * The Ref page's manual text for Demon's Souls (the PS3 original, not the 2020 remake), in our own
 * words from guides that agree (the commit names them). When each entry shows is manual.ts's call.
 * Game text (dialogue, item descriptions) is never quoted here (data-licensing.md).
 */

/** The story's parts: the opening, then the palace's first demon and each other world's first. */
export type DesStoryStage = 'fog' | 'nexus' | 'palace' | 'stonefang' | 'latria' | 'shrine' | 'valley';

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
        summary: 'Boletaria lies behind a wall of fog, and you have come through it.',
        notes: ['Others came in before you, and you will meet a few of them.'],
    },
    nexus: {
        title: 'The hall between worlds',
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
        notes: ['The people who raised it are long gone. It is their dead who keep strangers out.'],
    },
    valley: {
        title: 'Into the Valley of Defilement',
        summary: 'A poisoned swamp of plague and outcasts.',
        notes: ['Expect poison and plague underfoot. Its people live in squalor at the bottom of the kingdom.'],
    },
};

export const DES_CONTROLS: readonly DesHowTo[] = [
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
];

export const DES_HOW_TO_PLAY: readonly DesHowTo[] = [
    {
        id: 'stamina',
        title: 'Stamina',
        summary: 'Most actions drain your stamina; guard with too little and your guard breaks.',
        notes: ['It comes back by itself between actions, more slowly in heavy armour.'],
    },
    {
        id: 'weight',
        title: 'What you wear and carry',
        summary: 'Two loads count: what you wear, and all that you carry.',
        notes: [
            'Wear less than half of what you can, and you run and roll faster. The status screen shows it as Equip, beside the most you can wear.',
            'Your bag has a limit too, which Vitality raises. Stockpile Thomas keeps whatever you can spare.',
        ],
    },
    {
        id: 'stats',
        title: 'The eight stats',
        summary: 'A soul level raises one of them by a point.',
        notes: [
            'Vitality: more health, and more that you can carry.',
            'Intelligence: more magic points, and room for more spells.',
            'Endurance: more stamina, heavier gear worn, and slower poison.',
            'Strength: heavier weapons and shields used well.',
            'Dexterity: finer weapons used well, and softer falls.',
            'Magic: spells that hit harder.',
            'Faith: stronger miracles, and room for more of them.',
            'Luck: more things dropped, and slower plague.',
        ],
    },
    {
        id: 'ailments',
        title: 'Poison and plague',
        summary: 'Each has its own bar and its own cure.',
        notes: ['The swamps of the Valley of Defilement give you both. For plague, use a Widow’s Lotus; for poison, a Royal one.'],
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
