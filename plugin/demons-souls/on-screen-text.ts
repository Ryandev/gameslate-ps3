/*
 * What the game draws over play, for Ref's On screen page (DES-65): where each thing is, from the layout file beside the disc's menu
 * pictures, and what it tells, in our own words. No demon is named: the page is always shown.
 */

/** The game's screen, in its own pixels: the picture's too (tools/on-screen.ts). */
export const DES_SCREEN = { width: 1280, height: 720 } as const;

export const DES_SCREEN_PICTURE_ID = 'ref-screen';

export interface DesOnScreen {
    readonly label: string;
    readonly text: string;
    /** where its number stands, in the game's pixels: beside it, as on a phone a number is wider than a bar or a slot; none when the picture doesn't show it */
    readonly px?: readonly [number, number];
}

export const DES_ON_SCREEN: readonly DesOnScreen[] = [
    { label: 'Health', px: [520, 50], text: 'The red bar. Empty, you die. In soul form it stops at about half, however strong you are.' },
    { label: 'Magic', px: [335, 160], text: 'The blue bar. Spells and miracles take from it, and spice fills it again.' },
    { label: 'Stamina', px: [450, 145], text: 'The green bar. Hitting, blocking, rolling and running drain it. Let it fill before you raise your shield again.' },
    { label: 'Your own tendency', px: [65, 195], text: 'The large eye is lighter or darker as you are. What you do to people changes it.' },
    { label: 'This world’s tendency', px: [1095, 102], text: 'The small eye does the same for the world you are in, the Nexus included.' },
    { label: 'Spell or miracle', px: [191, 425], text: 'The one that you would cast next.' },
    { label: 'Left hand', px: [55, 585], text: 'What L1 and L2 use.' },
    { label: 'Right hand', px: [355, 585], text: 'What R1 and R2 use.' },
    { label: 'Item', px: [275, 690], text: 'What Square uses, and how many you have left.' },
    { label: 'Souls', px: [1100, 585], text: 'All that you carry. They pay for levels, gear and repairs, and stay behind where you die.' },
    { label: 'A demon’s health', px: [670, 565], text: 'A long bar at the foot of the screen, with the demon’s name, for as long as the fight lasts. Any other enemy has a small one over its head.' },
    { label: 'What ails you', text: 'Small pictures under your bars: poison, plague and bleeding, and gear about to break.' },
];

/** The picture's callouts, each place from 0 to 1, for the manual's `onScreen` page. */
export const DES_CALLOUTS = DES_ON_SCREEN.map(({ label, text, px }): { label: string; text: string; at?: [number, number] } => ({
    label,
    text,
    ...(px ? { at: [px[0] / DES_SCREEN.width, px[1] / DES_SCREEN.height] } : {}),
}));
