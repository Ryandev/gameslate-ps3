/*
 * Where the player is, from the area word (addresses.ts): the world in its top byte and the
 * world's block in the next, as the save file keeps them (jij3x/DemonSave-PS3's `layout.rs`) and
 * as the disc names the block's files (`m02_01_00_00`). Only the words a run read in memory while the
 * game's HUD named the place (top right) are listed (README, Verification). The HUD names the
 * world, never the block, so a world of several says which part: the blocks in the game's own order.
 * Any other word reads as Elsewhere until a run lifts it.
 */

export interface DesPlace {
    readonly id: string;
    readonly name: string;
}

/** A block of the world: a place with a map. */
export interface DesBlock extends DesPlace {
    /** its area word */
    readonly area: number;
    /** broadest first: the world as the HUD writes it, then the part where it has several */
    readonly levels: readonly string[];
}

/** The title, its menus and the profile list: no world is loaded. */
export const DES_MENUS: DesPlace = { id: 'menus', name: 'Menus' };

/** A loaded area whose word no run has confirmed: in a world, but not one the pack can name yet. */
export const DES_ELSEWHERE: DesPlace = { id: 'elsewhere', name: 'an area not tracked yet' };

/* a world's blocks, by their area words in order */
function world(id: string, name: string, areas: readonly number[]): DesBlock[] {
    return areas.map((area, i) =>
        areas.length === 1
            ? { id, name, area, levels: [name] }
            : { id: `${id}-${i + 1}`, name: `${name}, part ${i + 1}`, area, levels: [name, `Part ${i + 1}`] },
    );
}

/** Every block, each word beside the runs that read it under the HUD's name (README, Verification). */
export const DES_BLOCKS: readonly DesBlock[] = [
    ...world('the-nexus', 'The Nexus', [0x01000000 /* ds1, ds6, ds8, ds16, ds21b */]),
    ...world('tutorial', 'Tutorial', [
        0x08000000 /* ds2 to ds7, ds11-own, ds19, ds22 */, 0x08010000 /* des15 */, 0x08020000 /* des16 */,
    ]),
    ...world('boletarian-palace', 'Boletarian Palace', [
        0x02000000 /* ds11-a20 */, 0x02010000 /* ds11-a21 */, 0x02020000 /* ds11-a22 */, 0x02030000 /* ds20-b23 */,
    ]),
    ...world('shrine-of-storms', 'Shrine of Storms', [
        0x03010000 /* ds11-a31 */, 0x03020000 /* ds20-b32 */, 0x03030000 /* ds11-a33 */,
    ]),
    ...world('tower-of-latria', 'Tower of Latria', [
        0x04000000 /* ds20-b40 */, 0x04010000 /* ds11-a41 */, 0x04020000 /* des13 */,
    ]),
    ...world('valley-of-defilement', 'Valley of Defilement', [
        0x05000000 /* ds11-a50 */, 0x05010000 /* ds11-a51 */, 0x05020000 /* ds11-a52 */,
    ]),
    ...world('stonefang-tunnel', 'Stonefang Tunnel', [
        0x06000000 /* ds11-a60, ds16, ds21b (the game's own warp in) */, 0x06010000 /* ds20-b61 */, 0x06020000 /* des14 */,
    ]),
];

const byArea: ReadonlyMap<number, DesPlace> = new Map(DES_BLOCKS.map(b => [b.area, b]));

/** Every place a state can name, Menus first, each once. */
export const DES_PLACES: ReadonlyMap<string, DesPlace> = new Map(
    [DES_MENUS, ...DES_BLOCKS, DES_ELSEWHERE].map(p => [p.id, p]),
);

/** The place a loaded area's word names: Elsewhere for a word no run has confirmed. */
export function areaToPlace(area: number): DesPlace {
    return byArea.get(area) ?? DES_ELSEWHERE;
}

/** An area word's world, and its part of the world, from 0. */
export const worldOf = (area: number): number => area >>> 24;
export const partOf = (area: number): number => (area >>> 16) & 0xff;
