/*
 * Where the player is, from the area word (addresses.ts): the world in its top byte and the
 * world's block in the next, as the save file keeps them (jij3x/DemonSave-PS3's `layout.rs`).
 * Only the words a run read in memory while the game's HUD named the place (top right) are
 * listed (README, Verification). The HUD names the world, never the block, so each block's word
 * names its world. Any other word reads as Elsewhere until a run lifts it.
 */

export interface DesPlace {
    readonly id: string;
    readonly name: string;
    /** the world it belongs to; every place the HUD names is a world of its own */
    readonly world: string;
}

/** The title, its menus and the profile list: no world is loaded. */
export const DES_MENUS: DesPlace = { id: 'menus', name: 'Menus', world: 'Menus' };

/** A loaded area whose word no run has confirmed: in a world, but not one the pack can name yet. */
export const DES_ELSEWHERE: DesPlace = { id: 'elsewhere', name: 'an area not tracked yet', world: 'an area not tracked yet' };

/* a place as the HUD writes it */
const world = (id: string, name: string): DesPlace => ({ id, name, world: name });

const NEXUS = world('the-nexus', 'The Nexus');
const TUTORIAL = world('tutorial', 'Tutorial');
const BOLETARIA = world('boletarian-palace', 'Boletarian Palace');
const SHRINE = world('shrine-of-storms', 'Shrine of Storms');
const LATRIA = world('tower-of-latria', 'Tower of Latria');
const VALLEY = world('valley-of-defilement', 'Valley of Defilement');
const STONEFANG = world('stonefang-tunnel', 'Stonefang Tunnel');

/* each word beside the runs that read it under the HUD's name (README, Verification) */
const byArea = new Map<number, DesPlace>([
    [0x01000000, NEXUS] /* ds1, ds6, ds8, ds16 */,
    [0x08000000, TUTORIAL] /* ds2 to ds7, ds11-own, ds19 */,
    [0x02000000, BOLETARIA] /* ds11-a20 */,
    [0x02010000, BOLETARIA] /* ds11-a21 */,
    [0x02020000, BOLETARIA] /* ds11-a22 */,
    [0x02030000, BOLETARIA] /* ds20-b23 */,
    [0x03010000, SHRINE] /* ds11-a31 */,
    [0x03020000, SHRINE] /* ds20-b32 */,
    [0x03030000, SHRINE] /* ds11-a33 */,
    [0x04000000, LATRIA] /* ds20-b40 */,
    [0x04010000, LATRIA] /* ds11-a41 */,
    [0x05000000, VALLEY] /* ds11-a50 */,
    [0x05010000, VALLEY] /* ds11-a51 */,
    [0x05020000, VALLEY] /* ds11-a52 */,
    [0x06000000, STONEFANG] /* ds11-a60, ds16 */,
    [0x06010000, STONEFANG] /* ds20-b61 */,
]);

/** Every place a state can name, Menus first, each once. */
export const DES_PLACES: ReadonlyMap<string, DesPlace> = new Map(
    [DES_MENUS, ...byArea.values(), DES_ELSEWHERE].map(p => [p.id, p]),
);

/** The place a loaded area's word names: Elsewhere for a word no run has confirmed. */
export function areaToPlace(area: number): DesPlace {
    return byArea.get(area) ?? DES_ELSEWHERE;
}
