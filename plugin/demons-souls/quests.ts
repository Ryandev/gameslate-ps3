import type { Catalogue, Condition } from '@gameslate/sdk';
import { known } from './known.js';
import { PERSON_TOLD } from './manual.js';
import { locationOf, nameOf, OSTRAVAS_KEY, PLACES, type PersonPlace } from './step-places.js';
import { cameToNexus, story } from './story-marks.js';

/*
 * Side Quests: the people to be freed or helped, and the old king's sword. A row opens once its person may be named, and
 * ticks by the state the game keeps of them, or a key they need or give, which no way of losing is known of (not tried in a second game). Someone whose errand leaves
 * nothing that a read can tell has no row (README, Limitations). What to do was checked with the written guides, two for
 * each but where one alone tells of it; the words are ours.
 */

type Mission = Catalogue['missions'][number];
type Quest = Omit<Mission, 'group' | 'section'>;
type Pins = NonNullable<Mission['pins']>;

export const PEOPLE_SECTION = 'People to help';

const any = (...of: Condition[]): Condition => ({ any: of });
/* a step done opens its row, name and all: a key says so only of somebody who may be named (the sdk's getMissionReach) */
const fetched = (item: string, named: Condition): Condition => ({ all: [named, { has: item }] });
const to = ({ area, pinId }: PersonPlace, when?: Condition): Pins[number] => ({ pinId, locationId: locationOf(area), ...(when ? { when } : {}) });
const not = (of: Condition): Condition => ({ not: of });

const FREKE_FREE = any(story('frekeAgreed'), cameToNexus('freke'));
const YURIA_FREE = any(cameToNexus('yuria'), story('yuriaKilled'));
const URBAIN_FREE = any(story('urbainThanks'), cameToNexus('urbain'));
const KING_DONE = any(story('doranYields'), story('doranDead'));

const QUESTS: readonly Quest[] = [
    {
        id: 'quest_ostrava',
        title: nameOf(PLACES.ostrava1),
        where: 'Boletarian Palace: once in each of its four parts',
        reward: 'A gift each time, and a key at the end',
        detail: 'He turns up again further on after each rescue. Going back to a part can put him in danger there again, so look after him each time. If he falls, take the key he carries before you leave: it doesn’t come back.',
        done: OSTRAVAS_KEY,
        failed: story('ostravaDead'),
        revealWhen: known('ostrava'),
        steps: [
            { id: 'one', label: 'Part 1: clear the dreglings from the yard under his ledge, past the fog on top of the wall', done: any(story('ostrava1'), OSTRAVAS_KEY) },
            { id: 'two', label: 'Part 2: clear the end of the lower passage, where he is cornered', done: any(story('ostrava2'), OSTRAVAS_KEY) },
            { id: 'three', label: 'Part 3: raise the big gate, and kill the two red-eyed knights he is fighting', done: any(story('ostrava3'), OSTRAVAS_KEY) },
            { id: 'four', label: 'Part 4: talk to him indoors, past the last long stairs', done: OSTRAVAS_KEY },
        ],
        pins: [
            to(PLACES.ostrava1, not(story('ostrava1'))),
            to(PLACES.ostrava2, not(story('ostrava2'))),
            to(PLACES.ostrava3, not(story('ostrava3'))),
            to(PLACES.ostrava4),
        ],
    },
    {
        id: 'quest_biorr',
        title: nameOf(PLACES.biorr),
        where: 'The prison in Boletarian Palace, part 2, by its last fog',
        needsText: 'The Iron Ring of Keys, dropped by a Fat Official in part 3',
        reward: 'He fights beside you in parts 3 and 4',
        done: story('biorrFree'),
        failed: story('biorrDead'),
        revealWhen: known('biorr'),
        steps: [
            { id: 'keys', label: 'Part 3: shoot the Fat Official across the gap, then fetch the ring of keys he drops', done: any(fetched('iron-ring-of-keys', known('biorr')), story('biorrFree')) },
            { id: 'cell', label: 'Part 2: open the prison, then his cell', done: story('biorrFree') },
        ],
        pins: [to(PLACES.biorr)],
    },
    {
        id: 'quest_yuria',
        title: nameOf(PLACES.yuria),
        where: 'The top of the tower in Boletarian Palace, part 3',
        needsText: 'The Bloody Iron Key, from the Fat Official in the prison of part 2, and an Official’s Cap, from the one by the big gate of part 3',
        reward: 'The strongest spells, in the Nexus; each costs a demon’s soul',
        detail: 'The game shows her free once you are back in the Nexus, so the last tick waits until then.',
        done: YURIA_FREE,
        revealWhen: known('yuria'),
        steps: [
            { id: 'key', label: 'Get the Bloody Iron Key', done: any(fetched('bloody-iron-key', known('yuria')), YURIA_FREE) },
            { id: 'tower', label: 'In an Official’s Cap you pass for one of them, and the stairs at the top of the tower come down. The way up is behind the door by the fountain. Her guard has to die, and she only talks to you with the cap off', done: YURIA_FREE },
        ],
        pins: [to(PLACES.yuria)],
    },
    {
        id: 'quest_freke',
        title: nameOf(PLACES.freke),
        where: 'A cell on the third floor, east side, in the Tower of Latria, part 1',
        needsText: 'The Prison of Hope, Special Key: it hangs at the top of the spiral stairs behind the arrow machine',
        reward: 'Spells to learn in the Nexus; some cost a demon’s soul',
        done: FREKE_FREE,
        failed: story('frekeDead'),
        revealWhen: PERSON_TOLD.freke,
        steps: [
            { id: 'key', label: 'Get the Special Key', done: any(fetched('prison-of-hope-special-key', PERSON_TOLD.freke), FREKE_FREE) },
            { id: 'cell', label: 'Open his cell and talk to him', done: FREKE_FREE },
        ],
        pins: [to(PLACES.freke)],
    },
    {
        id: 'quest_urbain',
        title: nameOf(PLACES.urbain),
        where: 'The pit in the Shrine of Storms, part 2, behind the first reaper’s hall',
        needsText: 'Something to heal with: a black phantom waits down there',
        reward: 'Miracles to learn in the Nexus; some cost a demon’s soul',
        done: URBAIN_FREE,
        failed: story('urbainDead'),
        revealWhen: PERSON_TOLD.urbain,
        steps: [
            { id: 'phantom', label: 'Beat the black phantom in the pit: it stands between him and the way out. The trail of lights ends at the hole down', done: any(story('urbainSafe'), URBAIN_FREE) },
            { id: 'door', label: 'Open the door with the plate past the phantom, then go back and talk to him', done: URBAIN_FREE },
        ],
        pins: [to(PLACES.urbain)],
    },
    {
        id: 'quest_blige',
        title: nameOf(PLACES.blige),
        where: 'A cell under the fort in the Shrine of Storms, part 1',
        needsText: 'The Copper Key, at the bottom of the tower to the right of the fort’s first fog',
        reward: 'He sells to you, there and at the start of part 2',
        done: story('bligeFree'),
        failed: story('bligeDead'),
        revealWhen: known('blige'),
        pins: [to(PLACES.blige)],
    },
    {
        id: 'quest_rydell',
        title: nameOf(PLACES.rydell),
        where: 'A cell on the second floor, west side, in the Tower of Latria, part 1',
        needsText: 'The Prison of Hope, 2F W. Cell Key: it is up the first chain’s tower in part 2, and a plank leads across to it only while that world is Pure White (Ref, World tendency)',
        reward: 'A ring',
        done: story('rydellFree'),
        failed: story('rydellDead'),
        revealWhen: known('rydell'),
        pins: [to(PLACES.rydell)],
    },
    {
        id: 'quest_doran',
        title: nameOf(PLACES.doran),
        where: 'The mausoleum on the wall in Boletarian Palace, part 1, past a red-eyed knight',
        needsText: 'The Mausoleum Key, from the knight who needs help in each of the palace’s four parts',
        reward: 'The Demonbrandt, a sword. Killing him gives his armour too, but turns the world darker',
        done: KING_DONE,
        revealWhen: known('doran'),
        steps: [
            { id: 'door', label: 'Open the mausoleum', done: any(story('mausoleum'), KING_DONE) },
            { id: 'duel', label: 'Hurt him enough, and he lets you take the sword', done: KING_DONE },
        ],
        pins: [to(PLACES.doran)],
    },
];

export const missions: Mission[] = QUESTS.map(q => ({ ...q, group: 'side', section: PEOPLE_SECTION }));
