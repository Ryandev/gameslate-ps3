import type { Bytes, Condition } from '@mabelguide/sdk';
import type { DesBoss } from './manual-text.js';
import { PART_DEMON } from './archstones.js';
import { beatenFlag } from './manual.js';
import { isTreasureFlag, takenWhen } from './treasures.js';

/*
 * The ways through each part that its map pins: doors, fog gates, levers, ladders and lifts, by the numbers the disc's
 * map files give them, and the event flag that says one is open. Numbers alone: where each stands is read from the
 * player's disc as the map is built. scripts.test.ts runs the disc's own scripts on every one of these flags, with
 * DES_SCRIPTS set; tools/assets.test.ts finds each on its map, with DES_MAP.
 *
 * A label names what the player sees there and never what is behind it (DES-34): a demon's fog reads as any other.
 */

export type WayKind = 'doors' | 'fog' | 'levers' | 'climbs';

/** When the game has one open, of the flags of the world it is in; `demon`, once the part's demon is beaten. */
export type Opened =
    | { readonly set: number }
    | { readonly clear: number }
    | { readonly any: readonly Opened[] }
    | { readonly all: readonly Opened[] }
    | 'demon';

/** Something placed on the map: an object, or a region the script waits for the player in. */
export type Spot = { readonly object: number } | { readonly region: number };

export interface Way {
    readonly kind: WayKind;
    readonly label: string;
    readonly at: Spot;
    /** absent: the game keeps no lasting flag for it, or none is proved, and the pin says nothing of its state */
    readonly opened?: Opened;
    /** the flag that puts it there: before it is set the game has nothing in its place, so no pin */
    readonly placedBy?: number;
}

/** A ladder's two ends: one pin where both are on one level. */
export interface Ladder {
    readonly top: number;
    readonly bottom: number;
}

export interface PartWays {
    readonly ways: readonly Way[];
    readonly ladders: readonly Ladder[];
}

const set = (flag: number): Opened => ({ set: flag });
const any = (...of: Opened[]): Opened => ({ any: of });
const all = (...of: Opened[]): Opened => ({ all: of });
const by = (kind: WayKind, label: string) => (object: number, opened?: Opened): Way => ({ kind, label, at: { object }, ...(opened ? { opened } : {}) });
const door = by('doors', 'Door');
const gate = by('doors', 'Gate');
const drawbridge = by('doors', 'Drawbridge');
const fog = by('fog', 'Fog Gate');
const lever = by('levers', 'Lever');
const handle = by('levers', 'Handle');
const lift = by('climbs', 'Lift');
const liftAt = (region: number): Way => ({ kind: 'climbs', label: 'Lift', at: { region } });
const afterFlag = (placedBy: number, way: Way): Way => ({ ...way, placedBy });
const ladder = (top: number, bottom: number): Ladder => ({ top, bottom });
const part = (ways: readonly Way[], ladders: readonly Ladder[] = []): PartWays => ({ ways, ladders });

/** The walls that aren't there: struck, each breaks and is a way through. Until then the map draws a wall, as the player sees
 * one, and it has no pin (DES-37). Objects, so the part's collision doesn't have them; by number, by the part's area word. */
export const FALSE_WALLS: ReadonlyMap<number, readonly number[]> = new Map([
    [0x03010000, [1270, 1271]],
    [0x03020000, [1520]],
]);

/** Each part's, by its area word. A part not here has none (the Nexus, the Tutorial's first and last). */
export const PART_WAYS: ReadonlyMap<number, PartWays> = new Map([
    [
        0x02000000,
        part(
            [
                lever(1000, set(0)),
                gate(1001, set(0)),
                lever(1005, set(10)),
                door(1003, set(10)),
                lever(1006, set(50)),
                door(1004, set(50)),
                /* opens by the world's tendency alone: the script sets its flag afresh on each load */
                gate(1040, set(200)),
                door(1047, set(211)),
                fog(1055, set(240)),
                fog(1056, set(241)),
                fog(1057, set(242)),
                /* put there as the main gate goes up */
                afterFlag(0, fog(1999, 'demon')),
                afterFlag(0, fog(1995, 'demon')),
            ],
            [ladder(2026, 2027)],
        ),
    ],
    [
        0x02010000,
        part([
            door(1202, set(680)),
            door(1205, set(682)),
            door(1206, set(684)),
            door(1203, set(686)),
            door(1204, set(688)),
            fog(1260, set(670)),
            fog(1998, 'demon'),
            fog(1994, 'demon'),
        ]),
    ],
    [
        0x02020000,
        part(
            [
                lever(1450, set(1040)),
                /* open until it shuts behind the player, then opened by the lever */
                gate(1440, any({ clear: 1082 }, set(1040))),
                door(1460, set(1200)),
                door(1461, set(1201)),
                fog(1560, set(1260)),
                fog(1997, 'demon'),
                fog(1993, 'demon'),
            ],
            [ladder(2530, 2531), ladder(2532, 2533), ladder(2534, 2535)],
        ),
    ],
    /* the app leaves this part's demon out (manual.ts), so its fog has no state */
    [0x02030000, part([fog(1996), liftAt(2650), liftAt(2651)])],
    [
        0x03010000,
        part(
            [
                door(1331, set(639)),
                door(1206, 'demon'),
                fog(1332, set(644)),
                fog(1333, set(645)),
                fog(1334, set(646)),
                fog(1998, 'demon'),
                fog(1994, 'demon'),
            ],
            [ladder(2200, 2201)],
        ),
    ],
    [
        0x03020000,
        part([
            door(1412, set(1064)),
            door(1406, set(1074)),
            door(1409, set(1160)),
            door(1401, set(1122)),
            /* behind the demon; 1108, by which a load stands it open, is set as the fight starts, with the door still shut */
            door(1408, 'demon'),
            fog(1499, set(1111)),
            fog(1500, set(1112)),
            fog(1997, 'demon'),
            fog(1993, 'demon'),
        ]),
    ],
    [0x03030000, part([fog(1996, 'demon')])],
    [
        0x04000000,
        part([
            /* the corridors' and stairs' doors; the seventy cells' own would bury them */
            door(1080, set(200)),
            door(1082, set(201)),
            door(1087, set(202)),
            door(1088, set(203)),
            door(1084, set(230)),
            door(1085, set(240)),
            door(1086, set(250)),
            door(1091, any(set(270), set(271))),
            door(1092, any(set(280), set(281))),
            door(1093, set(290)),
            door(1094, set(300)),
            door(1090, set(310)),
            door(1096, set(315)),
            door(1097, set(320)),
            door(1095, set(354)),
            lever(1100, set(352)),
            fog(1131, set(420)),
            fog(1132, set(421)),
            fog(1133, set(422)),
            fog(1999, 'demon'),
        ]),
    ],
    [
        0x04010000,
        part([
            /* a pair of cages each, one up while the other is down: one pin a pair at each end */
            liftAt(1260),
            liftAt(1261),
            liftAt(1264),
            liftAt(1265),
            liftAt(1268),
            liftAt(1269),
            fog(1300, set(535)),
            fog(1301, set(536)),
            fog(1998, 'demon'),
            fog(1994, 'demon'),
        ]),
    ],
    [0x04020000, part([fog(1997, 'demon')])],
    [
        0x05000000,
        part(
            [
                drawbridge(1000, set(30)),
                drawbridge(1001, set(40)),
                /* the script takes the two away together */
                fog(1080, all(set(180), set(181))),
                fog(1081, all(set(180), set(181))),
                fog(1999, 'demon'),
                fog(1995, 'demon'),
            ],
            /* a third is there only in one world tendency, so it has no pin */
            [ladder(2000, 2001), ladder(2004, 2005)],
        ),
    ],
    [0x05010000, part([drawbridge(1200, set(512)), fog(1300, set(535)), fog(1301, set(536)), fog(1998, 'demon'), fog(1994, 'demon')])],
    [0x05020000, part([fog(1997, 'demon')], [ladder(2410, 2411), ladder(2412, 2413)])],
    [
        0x06000000,
        part([
            lever(1000, set(0)),
            door(1001, set(0)),
            /* two handles for one machine: 11 and 13 say the other one's turn has set it going */
            handle(1002, any(set(10), set(13))),
            handle(1026, any(set(12), set(11))),
            handle(1004, set(20)),
            handle(1016, set(80)),
            /* where the lift is called from, above and below */
            lift(1024),
            lift(1025),
            fog(1111, set(121)),
            fog(1112, set(122)),
            fog(1113, set(123)),
            fog(1999, 'demon'),
            fog(1995, 'demon'),
        ]),
    ],
    [
        0x06010000,
        part(
            [lift(1244), lift(1245), fog(1241, set(571)), fog(1242, set(572)), fog(1998, 'demon'), fog(1994, 'demon')],
            [ladder(2226, 2227), ladder(2228, 2229), ladder(2230, 2231), ladder(2232, 2233)],
        ),
    ],
    [0x06020000, part([fog(1993, 'demon')])],
    [0x08010000, part([fog(1271, set(14_291)), fog(1272, set(14_233))])],
]);

/** The flags the app is sent for these, from 0: every one above is below this, but the Tutorial's, which are among the
 * treasures' (treasures.ts). They belong to the world in play and are swapped on a load, as the treasures' are. */
const PAST_LAST = 1_728;

const setOf = (area: number): string => `ways-${area >>> 24}`;
export const WAY_SETS: readonly string[] = [...new Set([...PART_WAYS.keys()].filter(area => area >>> 24 !== 8).map(setOf))];

/** The world in play's flags, as the state carries them; none for a world with no way kept by them. */
export const wayFlags = (area: number, flags: Bytes): Record<string, number[]> =>
    WAY_SETS.includes(setOf(area)) ? { [setOf(area)]: Array.from({ length: PAST_LAST >> 3 }, (_, i) => flags.readUInt8(i)) } : {};

const flagWhen = (area: number, flag: number): Condition => {
    if (isTreasureFlag(flag)) return takenWhen(area, flag);
    if (flag < 0 || flag >= PAST_LAST) throw new Error(`flag ${flag} is no way's`);
    return { bit: { set: setOf(area), index: flag >> 3, mask: 1 << (flag & 7) } };
};

function demonOf(area: number): DesBoss {
    const demon = PART_DEMON.get(area);
    if (demon === undefined) throw new Error(`no demon named for part ${area.toString(16)}`);
    return demon;
}

/** When the game has nothing yet where a way of this part will be. */
export const absentWhen = (area: number, { placedBy }: Way): Condition | undefined => (placedBy === undefined ? undefined : { not: flagWhen(area, placedBy) });

/** When the game has a way of this part open. */
export function openedWhen(area: number, opened: Opened): Condition {
    if (opened === 'demon') return { flag: beatenFlag(demonOf(area)) };
    if ('set' in opened) return flagWhen(area, opened.set);
    if ('clear' in opened) return { not: flagWhen(area, opened.clear) };
    if ('any' in opened) return { any: opened.any.map(o => openedWhen(area, o)) };
    return { all: opened.all.map(o => openedWhen(area, o)) };
}
