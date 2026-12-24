import { actorLabelToSlug, type Condition } from '@gameslate/sdk';
import { PART_DEMON } from './archstones.js';
import type { DesBoss } from './manual-text.js';
import { beatenFlag } from './manual.js';
import { DES_BLOCKS } from './places.js';

/*
 * The kinds of enemy Ref lists: what each is called, which rows of the disc's character table (`npcparam.param`) are
 * that kind, and the parts whose map files place them. Row and area numbers only, checked against the player's own map files by
 * `enemies.test.ts` with DES_MAP set; what the rows say (health, souls, what does nothing to them) is read from the
 * player's disc when the list is built (tools/enemies.ts). The names are the ones players use, as the English game names only
 * its demons. The tips are ours.
 *
 * Two demons are left out, as the manual leaves them out: the palace's last and the Nexus's.
 */

/** The list's id: its build's, and its file's. */
export const ENEMIES_ASSET = 'enemies';

export interface DesKind {
    readonly name: string;
    /** its rows, but for the black phantoms, whose numbers would be taken for the ordinary ones' */
    readonly rows: readonly number[];
    /** the rows of its black phantoms */
    readonly phantoms?: readonly number[];
    /** the area words of the parts that place either */
    readonly parts: readonly number[];
    /** one with the long health bar, and which of the manual's demons it is */
    readonly boss?: DesBoss | 'vanguard';
    readonly tip?: string;
}

/** The demons, world by world. */
const BOSSES: readonly DesKind[] = [
    { name: 'Vanguard', boss: 'vanguard', rows: [103000, 103001], parts: [0x08010000, 0x03010000] },
    {
        name: 'Phalanx',
        boss: 'phalanx',
        rows: [500100],
        parts: [0x02000000],
        tip: 'Bring fire: firebombs, or turpentine on your blade, burn the small ones off it. Keep moving round to the side they have left bare, and rest behind a pillar when the spears start flying.',
    },
    {
        name: 'Tower Knight',
        boss: 'tower-knight',
        rows: [501000],
        parts: [0x02010000],
        tip: 'Its back is its blind side, and its ankles are what you can reach there: enough cuts and it falls over, leaving the head open. Deal with the crossbowmen on the walls before you begin.',
    },
    {
        name: 'Penetrator',
        boss: 'penetrator',
        rows: [502000],
        parts: [0x02020000],
        tip: 'Its sword reaches a long way, but it is slow. Keep circling, roll clear of each swing and strike once or twice after it, or shoot from across the hall.',
    },
    {
        name: 'Armor Spider',
        boss: 'armor-spider',
        rows: [510000],
        parts: [0x06000000],
        tip: 'Do not rush in. The nooks in the sides of the tunnel shelter you from the fireballs: shoot arrows or magic from one until it falls.',
    },
    {
        name: 'Flamelurker',
        boss: 'flamelurker',
        rows: [405000],
        parts: [0x06010000],
        tip: 'Magic hurts it most, and fire not at all. Give ground from each rush and answer with one blow, no more. Expect it to go wild near the end.',
    },
    {
        name: 'Dragon God',
        boss: 'dragon-god',
        rows: [605001],
        parts: [0x06020000],
        tip: 'This is a puzzle more than a fight: two ballistae bring it down, and one blow to the chin ends it. Its fists only come for what its eyes find, so go from pillar to pillar and smash the rubble between them out of its sight.',
    },
    {
        name: "Fool's Idol",
        boss: 'fools-idol',
        rows: [506000],
        parts: [0x04000000],
        tip: 'Before going in, kill the prisoner who prays to it, or it will rise again. Its copies have a health bar over their heads and the real one has not. Keep to the pillars, away from the traps on the floor.',
    },
    {
        name: 'Maneater',
        boss: 'maneater',
        rows: [304000],
        parts: [0x04010000],
        tip: 'Let the brazier in the middle take its blows, and cut off its tail. Hurt it fast: a second one joins before long.',
    },
    {
        name: 'Old Monk',
        boss: 'old-monk',
        rows: [],
        parts: [0x04020000],
        tip: 'Someone is called to fight in its place, and online that can be another player. Dodge the homing bolts, step out of the way of a swing and strike back from behind.',
    },
    {
        name: 'Adjudicator',
        boss: 'adjudicator',
        rows: [504000],
        parts: [0x03010000],
        tip: 'The bird riding on its head is what you have to kill. Archers and casters can reach it from the upper floors, wary of the tongue; with a blade, open up the old wound low on its body to make it drop its head to you.',
    },
    {
        name: 'Old Hero',
        boss: 'old-hero',
        rows: [602000],
        parts: [0x03020000],
        tip: 'Take your time: walking makes no sound it can follow, while running and each blow of yours give you away. One or two hits from behind, then slip off until its rage passes.',
    },
    {
        name: 'Storm King',
        boss: 'storm-king',
        rows: [503000],
        parts: [0x03030000],
        tip: 'Your own weapon will hardly reach. A sword lying on this field does: its swing carries into the clouds, so claim it before anything else, and practise on the small rays. The broken hut is your roof between passes.',
    },
    {
        name: 'Leechmonger',
        boss: 'leechmonger',
        rows: [509000],
        parts: [0x05000000],
        tip: 'Bring fire, and enough of it to outpace its healing. The high walkway you come in by is the place to throw or shoot from. Down below, a hit from its leeches weighs you down, so keep moving.',
    },
    {
        name: 'Dirty Colossus',
        boss: 'dirty-colossus',
        rows: [508000],
        parts: [0x05010000],
        tip: 'Stay close to a lit torch: its flame clears off the biting flies. Fire is what the giant itself fears most, on your blade or thrown.',
    },
    {
        name: 'Maiden Astraea',
        boss: 'maiden-astraea',
        rows: [604000],
        parts: [0x05020000],
        tip: 'The danger is the knight on guard. You can shoot past him from the drop on the right of the path, or face him and strike just after a heavy swing.',
    },
];

/** The rest, by the world each is first placed in. */
const OTHERS: readonly DesKind[] = [
    { name: 'Dregling', rows: [200000, 200001, 200002, 200010, 200012, 200013, 200014, 200015, 200016, 200017, 200018, 200019, 200020, 200021, 200030, 200031, 200032, 200033, 200034, 200035, 200036, 200037], phantoms: [200011], parts: [0x08000000, 0x02000000, 0x02010000] },
    { name: 'Boletarian Soldier', rows: [201000, 201001, 201010, 201012, 201013, 201014, 201015, 201016, 201017, 201031, 201036, 201037, 201039, 201050, 201051, 201052, 201053, 201054, 201056, 201057, 201058, 201072], parts: [0x08010000, 0x02000000, 0x02010000, 0x02020000, 0x02030000] },
    { name: 'Blue Eye Knight', rows: [202001, 202002, 202012, 202013, 202030, 202033], phantoms: [202011, 202031], parts: [0x08010000, 0x02000000, 0x02010000] },
    { name: 'Red Eye Knight', rows: [202050, 202052, 202053, 202054, 202070, 202072], parts: [0x02000000, 0x02020000, 0x02030000] },
    { name: 'Hoplite', rows: [500000, 500002, 500003], parts: [0x02000000, 0x02010000] },
    { name: 'War Dog', rows: [301000, 301001, 301002], parts: [0x02010000, 0x02020000, 0x06000000] },
    { name: 'Fat Official', rows: [208000, 208001, 208002, 208005, 208007, 208023, 208024, 208025, 208070], phantoms: [208006], parts: [0x02010000, 0x02020000, 0x02030000, 0x06000000, 0x06010000] },
    { name: 'Imperial Spy', rows: [203000, 203070], parts: [0x02020000, 0x02030000] },
    { name: 'Red Dragon', rows: [513000, 513001], parts: [0x02000000, 0x02010000] },
    { name: 'Blue Dragon', rows: [512000], parts: [0x02000000, 0x02030000] },
    { name: 'Scale Miner', rows: [211000, 211002, 211003, 211006, 211007, 211008, 211009, 211010, 211012, 211013, 211014, 211015, 211016, 211018, 211020, 211022, 211023, 211026, 211027, 211028, 211030, 211032, 211033, 211038, 211300, 211301, 211302, 211303, 211310, 211311, 211312, 211320], phantoms: [211019], parts: [0x06000000, 0x06010000] },
    { name: 'Fire Lizard', rows: [312000], parts: [0x06000000] },
    { name: 'Rock Worm', rows: [310000, 310001, 310002], parts: [0x06010000] },
    { name: 'Bearbug', rows: [313005], phantoms: [313007], parts: [0x06010000] },
    { name: 'Flying Bearbug', rows: [313004, 313006], parts: [0x06010000] },
    { name: 'Large Bearbug', rows: [313003], parts: [0x06010000] },
    { name: 'Giant Bearbug', rows: [313000, 313001, 313002], parts: [0x06010000] },
    { name: 'Prisoner', rows: [207000, 207001, 207002, 207003, 207004, 207005, 207006], parts: [0x04000000, 0x04010000] },
    { name: 'Prisoner Horde', rows: [207500, 207501], parts: [0x04000000, 0x04010000] },
    { name: 'Mind Flayer', rows: [403000], phantoms: [403005, 403008], parts: [0x04000000, 0x04010000, 0x04020000] },
    { name: 'Gargoyle', rows: [305000, 305001, 305094, 305095, 305096, 305097, 305098, 305099], parts: [0x04010000] },
    { name: 'Man Centipede', rows: [507001, 507003], parts: [0x04010000, 0x04020000] },
    { name: 'Giant Man Centipede', rows: [507000], phantoms: [507002], parts: [0x04010000] },
    { name: 'Silver Skeleton', rows: [402100, 402101, 402102, 402103, 402104, 402131, 402132], phantoms: [402105, 402106, 402107], parts: [0x03010000, 0x03020000] },
    { name: 'Gold Skeleton', rows: [402004, 402030], phantoms: [402005, 402031], parts: [0x03010000, 0x03020000] },
    { name: 'Black Skeleton', rows: [402200, 402201, 402230], phantoms: [402231], parts: [0x03010000, 0x03020000] },
    { name: 'Storm Beast', rows: [503100, 503101, 503102, 503103, 503104], parts: [0x03010000, 0x03020000, 0x03030000] },
    { name: 'Hawk', rows: [303000], parts: [0x03010000] },
    { name: 'Reaper', rows: [401000, 401001], parts: [0x03020000] },
    { name: 'Shadowlurker', rows: [212000, 212001, 212002], parts: [0x03020000] },
    { name: 'Shadow Woman', rows: [213000, 213002], parts: [0x03020000] },
    { name: 'Phosphorescent Slug', rows: [307000, 307001, 307100], parts: [0x03020000, 0x05010000] },
    { name: 'Depraved One', rows: [210000, 210002, 210003, 210004, 210009, 210011, 210013, 210015, 210016], phantoms: [210005, 210006], parts: [0x05000000, 0x05010000, 0x05020000] },
    { name: 'Giant Depraved One', rows: [210100, 210101], phantoms: [210102], parts: [0x05000000, 0x05010000] },
    { name: 'Plague Rat', rows: [306000], parts: [0x05000000] },
    { name: 'Giant Tick', rows: [318000], parts: [0x05000000] },
    { name: 'Giant Mosquito', rows: [309000], parts: [0x05010000] },
    { name: 'Poison Jelly', rows: [308000], parts: [0x05010000] },
    { name: 'Plague Baby', rows: [604100], parts: [0x05020000] },
    { name: 'Crystal Lizard', rows: [311000, 311001, 311002, 311003, 311004, 311005, 311006, 311007, 311008, 311009, 311010, 311011, 311013, 311014, 311015, 311016, 311017, 311018, 311019], parts: [0x02000000, 0x02010000, 0x02020000, 0x02030000, 0x03010000, 0x03020000, 0x03030000, 0x04000000, 0x04010000, 0x04020000, 0x05000000, 0x05010000, 0x05020000, 0x06000000, 0x06010000, 0x06020000] },
    { name: 'Primeval Demon', rows: [511000, 511001, 511002, 511003, 511004], parts: [0x02020000, 0x03020000, 0x04010000, 0x05010000, 0x06000000] },
];

export const DES_KINDS: readonly DesKind[] = [...BOSSES, ...OTHERS];

export const kindSlug = (kind: DesKind): string => actorLabelToSlug(kind.name);

const kindOfRow: ReadonlyMap<number, DesKind> = new Map(DES_KINDS.flatMap(k => [...k.rows, ...(k.phantoms ?? [])].map((row): [number, DesKind] => [row, k])));

/** The kind a character's row (`DesCharacter.param`) is; none for people, dummies and the two left out. */
export const findKind = (row: number): DesKind | undefined => kindOfRow.get(row);

/** The flag that says one has been met since the save was loaded; the game itself keeps no such record. */
export const metFlag = (kind: DesKind): string => `met-${kindSlug(kind)}`;

/** The kinds a play session can meet. A demon of the manual's isn't one: it is named once
 * beaten, as there (DES-14). The Vanguard is: the opening puts it in the player's way, and no flag read here says it fell. */
export const MEETABLE: readonly DesKind[] = DES_KINDS.filter(k => k.boss === undefined || k.boss === 'vanguard');

/** When a kind is named: met, or the demon beaten of a part it is in, which can't be reached without walking that part. */
export function seenWhen(kind: DesKind): Condition {
    if (kind.boss !== undefined && kind.boss !== 'vanguard') return { flag: beatenFlag(kind.boss) };
    const passed = kind.parts.flatMap(area => {
        const demon = PART_DEMON.get(area);
        return demon ? [{ flag: beatenFlag(demon) }] : [];
    });
    return { any: [{ flag: metFlag(kind) }, ...passed] };
}

/** Where a kind is met, a line a world: "Boletarian Palace, parts 1, 2 and 3". */
export function whereMet(kind: DesKind): string[] {
    const worlds = new Map<string, string[]>();
    for (const { area, levels } of DES_BLOCKS) {
        if (!kind.parts.includes(area)) continue;
        const [world, part] = levels;
        if (world === undefined) continue;
        worlds.set(world, [...(worlds.get(world) ?? []), ...(part === undefined ? [] : [part.replace('Part ', '')])]);
    }
    return [...worlds].map(([world, parts]) => {
        const last = parts[parts.length - 1];
        if (last === undefined) return world;
        return parts.length === 1 ? `${world}, part ${last}` : `${world}, parts ${parts.slice(0, -1).join(', ')} and ${last}`;
    });
}
