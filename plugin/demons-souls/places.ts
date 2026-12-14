/*
 * Where the player is, from the area word (addresses.ts). Only the words a run saw against the
 * game's screen name a place (README, Verification): the Nexus (0x01000000) and the Tutorial
 * (0x08000000). The five worlds' words are known only as a lead (DemonSave-PS3's save-file
 * table, taken from Wulf2k/DeS-SaveEdit, read as top byte the world and next the block), not
 * confirmed in memory, so any other word reads as Elsewhere until a run in that world lifts it.
 */

export interface DesPlace {
    readonly id: string;
    readonly name: string;
    /** the world it belongs to; the Nexus and the Tutorial are their own */
    readonly world: string;
}

/** The title, its menus and the profile list: no world is loaded. */
export const DES_MENUS: DesPlace = { id: 'menus', name: 'Menus', world: 'Menus' };

/** A loaded area whose word no run has confirmed: in a world, but not one the pack can name yet. */
export const DES_ELSEWHERE: DesPlace = { id: 'elsewhere', name: 'an area not tracked yet', world: 'an area not tracked yet' };

const byArea = new Map<number, DesPlace>([
    [0x01000000, { id: 'the-nexus', name: 'The Nexus', world: 'The Nexus' }],
    [0x08000000, { id: 'tutorial', name: 'Tutorial', world: 'Tutorial' }],
]);

/** Every place a state can name, Menus first. */
export const DES_PLACES: ReadonlyMap<string, DesPlace> = new Map(
    [DES_MENUS, ...byArea.values(), DES_ELSEWHERE].map(p => [p.id, p]),
);

/** The place a loaded area's word names: Elsewhere for a word no run has confirmed. */
export function areaToPlace(area: number): DesPlace {
    return byArea.get(area) ?? DES_ELSEWHERE;
}
