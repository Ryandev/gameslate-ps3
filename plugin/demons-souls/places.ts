/*! Derived from jij3x/DemonSave-PS3 (MIT, Copyright (c) 2026 jij3x): world and block numbers and their names, from its data/warps.json */

/*
 * Where the player is, from the area word (addresses.ts): its top byte is the world, the next the
 * block (an area of the world), as the save file's own world and block bytes number them.
 * Seen on the game's screen (README, Verification): The Nexus (0x01000000) and the Tutorial
 * (0x08000000). The other worlds' numbers are DemonSave-PS3's, read from saves rather than from
 * memory: a world or block this table lacks makes the read throw rather than name a guess.
 */

export interface DesPlace {
    readonly id: string;
    readonly name: string;
    /** the world it belongs to; the Nexus and the Tutorial are their own */
    readonly world: string;
}

const WORLD_NAMES: Readonly<Record<number, string>> = {
    1: 'The Nexus',
    2: 'Boletarian Palace',
    3: 'Shrine of Storms',
    4: 'Tower of Latria',
    5: 'Valley of Defilement',
    6: 'Stonefang Tunnel',
    8: 'Tutorial',
};

/* [world, block, area name] */
const AREAS: ReadonlyArray<readonly [number, number, string]> = [
    [1, 0, 'The Nexus'],
    [2, 0, 'Gates of Boletaria'],
    [2, 1, "The Lord's Path"],
    [2, 2, 'Inner Ward'],
    [2, 3, "The King's Tower"],
    [3, 1, "Island's Edge"],
    [3, 2, 'The Ritual Path'],
    [3, 3, 'Altar of Storms'],
    [4, 0, 'Prison of Hope'],
    [4, 1, 'Upper Latria'],
    [4, 2, 'The Ivory Tower'],
    [5, 0, 'Depraved Chasm'],
    [5, 1, 'Swamp of Sorrow'],
    [5, 2, 'Rotting Haven'],
    [6, 0, 'Smithing Grounds'],
    [6, 1, 'The Tunnel City'],
    [6, 2, 'Underground Temple'],
    [8, 0, 'Tutorial'],
];

const slug = (name: string) =>
    name
        .toLowerCase()
        .replace(/'/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');

/** The title, its menus and the profile list: no world is loaded. */
export const DES_MENUS: DesPlace = { id: 'menus', name: 'Menus', world: 'Menus' };

const byArea = new Map<number, DesPlace>(
    AREAS.map(([world, block, name]) => {
        const worldName = WORLD_NAMES[world];
        if (worldName === undefined) throw new Error(`demons-souls: world ${world} has no name`);
        return [(world << 8) | block, { id: slug(name), name, world: worldName }];
    }),
);

/** Every place a state can name, Menus first. */
export const DES_PLACES: ReadonlyMap<string, DesPlace> = new Map(
    [DES_MENUS, ...byArea.values()].map(p => [p.id, p]),
);

const hex = (n: number) => `0x${n.toString(16).padStart(8, '0')}`;

/** The place an area word names; throws on one the table lacks, or on low bytes no run showed. */
export function getPlace(area: number): DesPlace {
    if ((area & 0xffff) !== 0)
        throw new Error(`demons-souls: area ${hex(area)} has low bytes no run has shown`);
    const place = byArea.get(area >>> 16);
    if (!place) throw new Error(`demons-souls: area ${hex(area)} is no place the pack knows`);
    return place;
}
