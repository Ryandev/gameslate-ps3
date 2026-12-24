import { actorLabelToSlug, type ActorFacts, type ActorFilter, type Condition } from '@gameslate/sdk';
import { PART_DEMON } from './archstones.js';
import type { DesBoss } from './manual-text.js';
import { beatenFlag, demonNamed, foughtFlag } from './manual.js';
import { DES_BLOCKS } from './places.js';
import { reachedWhen } from './reach.js';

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
        tip: 'The shield-bearers stuck to it are what hurts you. Fire kills them quickest, and so does a blow from behind, where no shield covers them. The pillars are the place to heal.',
    },
    {
        name: 'Tower Knight',
        boss: 'tower-knight',
        rows: [501000],
        parts: [0x02010000],
        tip: 'The head takes the most harm, but a sword cannot reach it until the giant is down. Once the crossbowmen on the walls are dead, you can work at its heels from behind until it drops.',
    },
    {
        name: 'Penetrator',
        boss: 'penetrator',
        rows: [502000],
        parts: [0x02020000],
        tip: 'Its sword reaches a long way, but it is slow. Keep circling, roll clear of each swing and strike after it, or shoot from across the hall.',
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
        tip: 'Hit back only when a charge or a burst of fire has gone past you, never into one. Spells serve you better than steel. Save your healing for the end, when it grows fiercer.',
    },
    {
        name: 'Dragon God',
        boss: 'dragon-god',
        rows: [605001],
        parts: [0x06020000],
        tip: 'Your own weapon counts for nothing until the two ballistae have knocked it flat; then go for the chin. Reaching them is the hard part: break the rubble while its eyes are turned away, since it punches at whatever it sees.',
    },
    {
        name: "Fool's Idol",
        boss: 'fools-idol',
        rows: [506000],
        parts: [0x04000000],
        tip: 'Marks on the floor hold you still, so fight from the pillars. When there are several of it, lock on to each: the one with no bar is real. It only stays dead if the prisoner praying for it, outside the hall, died first.',
    },
    {
        name: 'Maneater',
        boss: 'maneater',
        rows: [304000],
        parts: [0x04010000],
        tip: 'Stay with the one you have hurt until it is dead, even when a second flies in, as it will once the first is low or has had long enough. The fire in the middle is cover from both, and the tail can be cut off.',
    },
    {
        name: 'Old Monk',
        boss: 'old-monk',
        rows: [],
        parts: [0x04020000],
        tip: 'You duel someone called up in its place, and online that can be another player, armed as they like. Keep out of reach, roll from whatever is cast at you, and strike when a swing misses.',
    },
    {
        name: 'Adjudicator',
        boss: 'adjudicator',
        rows: [504000],
        parts: [0x03010000],
        tip: 'While it stands, only an arrow or a spell reaches its weak spot, the bird on its crown. Make it fall and a sword will do: it goes over if you keep cutting the gash in its side. Upstairs watch for the tongue, on the ground for the cleaver.',
    },
    {
        name: 'Old Hero',
        boss: 'old-hero',
        rows: [602000],
        parts: [0x03020000],
        tip: 'Arrows and spells from well away are the safest way to hurt it. It has no eyes: moving gives you away, running most of all, and the Thief’s Ring hides a slow walk.',
    },
    {
        name: 'Storm King',
        boss: 'storm-king',
        rows: [503000],
        parts: [0x03030000],
        tip: 'Stay by the ruined hut: its walls stop the barbs while the great ray flies over, and once it has gone past you can step out and hit it. Better still is the sword planted in the ground here, which cuts things in the air, the lesser rays included.',
    },
    {
        name: 'Leechmonger',
        boss: 'leechmonger',
        rows: [509000],
        parts: [0x05000000],
        tip: 'Nothing forces you down to it: from the walkway near the entrance a bow or a spell will do, as long as you hurt it quicker than it mends. If you do go down, put turpentine on your weapon and roll clear of the balls of leeches, which cling and slow you.',
    },
    {
        name: 'Dirty Colossus',
        boss: 'dirty-colossus',
        rows: [508000],
        parts: [0x05010000],
        tip: 'Its arms are slow, and a roll at the right time carries you past them; then use what burns, turpentine or firebombs.',
    },
    {
        name: 'Maiden Astraea',
        boss: 'maiden-astraea',
        rows: [604000],
        parts: [0x05020000],
        tip: 'Keep to the path: the swamp beside it brings plague. The knight who bars it hits very hard, so dodge first and answer second.',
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

/** The part whose own boss it is; elsewhere it is one enemy among others. */
const VANGUARD_PART = 0x08010000;

export const DES_KINDS: readonly DesKind[] = [...BOSSES, ...OTHERS];

export const kindSlug = (kind: DesKind): string => actorLabelToSlug(kind.name);

const kindOfRow: ReadonlyMap<number, DesKind> = new Map(DES_KINDS.flatMap(k => [...k.rows, ...(k.phantoms ?? [])].map((row): [number, DesKind] => [row, k])));

/** The kind a character's row (`DesCharacter.param`) is; none for people, dummies and the two left out. */
export const findKind = (row: number): DesKind | undefined => kindOfRow.get(row);

/** The manual's demon a kind is, if it is one. */
const demonOf = ({ boss }: DesKind): DesBoss | undefined => (boss === 'vanguard' ? undefined : boss);

/** The flag that says one has been met: a demon of the manual's by its fight begun (fights.ts), any other since the
 * save was loaded, as the game itself keeps no such record. */
export const metFlag = (kind: DesKind): string => {
    const demon = demonOf(kind);
    return demon === undefined ? `met-${kindSlug(kind)}` : foughtFlag(demon);
};

/** The kinds met by coming near. A demon of the manual's isn't one: standing outside its fog may be near enough.
 * The Vanguard is: the opening puts it in the player's way, and no flag read here says it fell. */
export const MEETABLE: readonly DesKind[] = DES_KINDS.filter(k => demonOf(k) === undefined);

/** When a kind is named: a demon as the manual names it, any other once met, or the demon beaten of a part it is in, which can't be reached without walking that part. */
export function seenWhen(kind: DesKind): Condition {
    const demon = demonOf(kind);
    if (demon !== undefined) return demonNamed(demon);
    const passed = kind.parts.flatMap(area => {
        const passedBy = PART_DEMON.get(area);
        return passedBy ? [{ flag: beatenFlag(passedBy) }] : [];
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

const KIND_FILTER = 'kind';
const BOSS_CHOICE = 'boss';
const AREA_FILTER = 'area';

/** The parts that place any kind, as the list's areas. */
const AREAS = DES_BLOCKS.filter(({ area }) => DES_KINDS.some(k => k.parts.includes(area)));

/** The chips over the list: the bosses, and the part an enemy is met in, none named before the player has reached it. */
export const ENEMY_FILTERS: ActorFilter[] = [
    { id: KIND_FILTER, label: 'Kind', choices: [{ id: BOSS_CHOICE, label: 'Bosses' }] },
    {
        id: AREA_FILTER,
        label: 'Area',
        choices: AREAS.map(({ id, name, area }) => {
            const revealWhen = reachedWhen(area);
            return { id, label: name, locationId: id, ...(revealWhen ? { revealWhen } : {}) };
        }),
        startsOnHere: true,
    },
];

/** Which of those chips a kind is under. */
export const filtersOf = (kind: DesKind): NonNullable<ActorFacts['filters']> => ({
    ...(kind.boss === undefined ? {} : { [KIND_FILTER]: [BOSS_CHOICE] }),
    [AREA_FILTER]: AREAS.filter(({ area }) => kind.parts.includes(area)).map(({ id }) => id),
});

const kindOfDemon: ReadonlyMap<string, DesKind> = new Map(DES_KINDS.flatMap(k => (k.boss === undefined ? [] : [[k.boss, k]])));

/** What a boss of a part is called, once it may be: the part's demon, or in the opening the Vanguard. None for the two left out. */
export function bossNamed(part: number, met: ReadonlySet<string>): string | undefined {
    const kind = kindOfDemon.get(PART_DEMON.get(part) ?? (part === VANGUARD_PART ? 'vanguard' : ''));
    return kind && met.has(metFlag(kind)) ? kind.name : undefined;
}
