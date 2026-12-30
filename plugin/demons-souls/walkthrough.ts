import { guardNotNull, type Catalogue, type Condition } from '@mabelguide/sdk';
import type { DesBoss } from './manual-text.js';
import { visited } from './known.js';
import { beatenFlag, OUT_OF_THE_TUTORIAL } from './manual.js';
import { NEXUS, NEXUS_STONES, PAST_THE_ARCHSTONES } from './nexus.js';
import { personPictureId } from './ref-pictures.js';
import { CHAINS, locationOf, PLACES, REVIVER, wayPinId } from './step-places.js';
import { story, type StoryMark } from './story-marks.js';

/*
 * The main way through the game, which Missions says the next step of. A chapter an archstone, as the game has them; past
 * the palace's first demon the player picks the order, and the list's is only the one we suggest, said where it matters. The app
 * takes a chapter for done with its last step, and each world's parts open one after the other, so the last demon of a
 * world always ends its chapter.
 *
 * A step is only what the game keeps: a demon beaten, or a way opened that has to be. Each way counts as open too by
 * whatever can only come after it, so none waits for ever. No title or text names a demon, or anyone the player may not have
 * met: Ref holds those back until their fight. What to do was checked with the written guides, and places with the disc's maps; the words are ours.
 */

type Walkthrough = NonNullable<Catalogue['walkthrough']>;
type Chapter = Walkthrough['chapters'][number];
type Step = Chapter['steps'][number];

const any = (...of: Condition[]): Condition => ({ any: of });
const all = (...of: Condition[]): Condition => ({ all: of });
const beaten = (boss: DesBoss): Condition => ({ flag: beatenFlag(boss) });

interface At {
    readonly locationId: string;
    readonly pinId: string;
}
const object = (area: number, id: number): At => ({ locationId: locationOf(area), pinId: wayPinId(area, id) });
const person = ({ area, pinId }: { readonly area: number; readonly pinId: string }): At => ({ locationId: locationOf(area), pinId });

const step = (id: string, title: string, at: At, done: Condition, text: string, shows?: Step['shows']): Step => ({
    id: `step_${id}`,
    title,
    text,
    done,
    ...at,
    ...(shows ? { shows } : {}),
});
/** A demon, by the fog gate its fight is behind. */
const demon = (boss: DesBoss, title: string, at: At, text: string): Step => step(boss.replaceAll('-', '_'), title, at, beaten(boss), text);
/** Through the Nexus to a world's first part: done once the player has been to that world, or did what is past its archstone. */
const goTo = (id: string, world: number, past: Condition, text: string): Step => {
    const stone = NEXUS_STONES.find(s => s.world === world);
    guardNotNull(stone, `no archstone to world ${world}`);
    return step(`to_${id}`, `Go to ${stone.name}`, { locationId: locationOf(NEXUS), pinId: stone.pinId }, any(visited(world), past), text);
};
/** The first thing to do in a part that any other open archstone could come before: it says so, wherever Next lands. */
const orElsewhere = (first: Step): Step => ({ ...first, text: `${first.text} Any other open archstone will do as well.` });
/** Something opened on the way to a demon: behind the player for good once that one is beaten. */
const opened = (mark: StoryMark, before: DesBoss, title: string, at: At, text: string): Step =>
    step(mark.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`), title, at, any(story(mark), beaten(before)), text);

const chapter = (id: string, title: string, steps: Step[], revealWhen?: Condition): Chapter => ({
    id: `way_${id}`,
    title,
    steps,
    ...(revealWhen ? { revealWhen } : {}),
});

/** Every world's last demon beaten: the way below the Nexus is there. */
export const FIVE_WORLDS = all(beaten('dragon-god'), beaten('old-monk'), beaten('storm-king'), beaten('maiden-astraea'), story('palaceEnd'));
/** A chapter the player may go on with at any time once the archstones are open: listed from then on, with the step they are at in
 * it, whichever world Next leads to. */
const freely = (id: string, title: string, steps: Step[]): Chapter =>
    chapter(id, title, steps.map((s, i) => ({ ...s, revealWhen: steps[i - 1]?.done ?? PAST_THE_ARCHSTONES })), PAST_THE_ARCHSTONES);

const [PALACE_1, PALACE_2, PALACE_3, PALACE_4] = [0x02000000, 0x02010000, 0x02020000, 0x02030000];
const [SHRINE_1, SHRINE_2, SHRINE_3] = [0x03010000, 0x03020000, 0x03030000];
const [LATRIA_1, LATRIA_2, LATRIA_3] = [0x04000000, 0x04010000, 0x04020000];
const [VALLEY_1, VALLEY_2, VALLEY_3] = [0x05000000, 0x05010000, 0x05020000];
const [STONEFANG_1, STONEFANG_2, STONEFANG_3] = [0x06000000, 0x06010000, 0x06020000];
const TUTORIAL_2 = 0x08010000;

export const walkthrough: Walkthrough = {
    chapters: [
        chapter('tutorial', 'The Tutorial', [
            step(
                'tutorial',
                'Get through the Tutorial',
                object(TUTORIAL_2, 1272),
                OUT_OF_THE_TUTORIAL,
                'From the first room, there is one way on: the messages on the floor teach the buttons as you go. The last fog hides something far too big for you. Win or lose, the game goes on from there.',
            ),
        ]),
        chapter('palace_1', 'Boletarian Palace, part 1', [
            goTo('palace', 2, any(story('mainGate'), beaten('phalanx')), 'From the floor of the Nexus, touch the archstone to Boletarian Palace. It is the only one open for now.'),
            opened(
                'mainGate',
                'phalanx',
                'Raise the main gate',
                object(PALACE_1, 1000),
                'From the archstone, take the stairs on the left and work along the top of the wall. They lead to a long bridge, which a dragon burns whenever somebody sets foot on it. Let it pass once while you wait on the stairs, then cross before it is back, without stopping to fight. The lever is in the room straight across. Another, at the foot of the stairs beyond, opens a short way back to the archstone.',
            ),
            demon(
                'phalanx',
                'Beat the demon behind the main gate',
                object(PALACE_1, 1999),
                'From the archstone, go straight on through the raised gate to the fog. Bring firebombs, or turpentine for your weapon: shields face you on every side, and fire is what thins them out.',
            ),
            step(
                'archstones',
                'Hear out the Monumental',
                person(PLACES.monumental),
                PAST_THE_ARCHSTONES,
                'From the floor of the Nexus, talk to the Maiden in Black first: she sends you up. The Monumental sits by a candle on the highest balcony. Hear him out, whatever you answer, and the other four archstones open; from then on the Maiden sells you soul levels.',
                [{ icon: personPictureId('monumental') }],
            ),
        ]),
        freely('stonefang', 'Stonefang Tunnel, parts 1 to 3', [
            goTo(
                'stonefang',
                6,
                any(story('tunnelGate'), beaten('armor-spider')),
                'From the Nexus, any of the five archstones will do now, in any order. We suggest Stonefang Tunnel: many of its miners go on digging until you hit them, though those with picks attack.',
            ),
            orElsewhere(opened(
                'tunnelGate',
                'armor-spider',
                'Raise the gate in Stonefang Tunnel, part 1',
                object(STONEFANG_1, 1000),
                'From its archstone, the way on is behind a shut gate. Bring a weapon that thrusts, as their scales turn other blows. The gate is above the miners’ floor and its lever is down among them, so drop down for it and walk back round.',
            )),
            opened(
                'magma',
                'armor-spider',
                'Cool the magma pit',
                object(STONEFANG_1, 1004),
                'From the gate you raised, the way on the right ends at a pit of magma. Take the fog on the left instead, and follow the passage past the miners to a handle: turn it, and the pit cools.',
            ),
            demon(
                'armor-spider',
                'Beat the demon of Stonefang Tunnel, part 1',
                object(STONEFANG_1, 1999),
                'From the cooled pit, go across and ride the lift down to the fog. Past it is a long tunnel with the demon at the other end, and you needn’t go to it: arrows and spells carry that far. Its fire comes up the tunnel at you, but a hollow in the left-hand wall is out of its line.',
            ),
            orElsewhere(
                demon(
                    'flamelurker',
                    'Beat the demon of Stonefang Tunnel, part 2',
                    object(STONEFANG_2, 1998),
                    'From the second archstone, the way on the right ends at a deep shaft. Look before each drop: ledges lead all the way down, but a miss kills. It saves you most of the tunnels. At the bottom, take the tunnel on to the fog. The demon there shrugs off fire, and magic hurts it most.',
                ),
            ),
            orElsewhere(
                demon(
                    'dragon-god',
                    'Beat the archdemon of Stonefang Tunnel, part 3',
                    object(STONEFANG_3, 1993),
                    'From the third archstone, a long hallway leads to the fog. Two great ballistas win this fight, not your own weapon: one is at the top of the stairs, the other at the end of the lower level. Being seen on the way is the danger, so cross between pillars only while its head is turned, and hit any rubble that blocks you. When it lies still, stay out of its breath as you strike. Your first archdemon also lifts the fog in Boletarian Palace, part 3, which you reach by beating part 2’s demon.',
                ),
            ),
        ]),
        freely('shrine', 'Shrine of Storms, parts 1 to 3', [
            orElsewhere(goTo('shrine', 3, beaten('adjudicator'), 'From the Nexus, touch the archstone to the Shrine of Storms.')),
            orElsewhere(
                demon(
                    'adjudicator',
                    'Beat the demon of the Shrine of Storms, part 1',
                    object(SHRINE_1, 1998),
                    'From its archstone, climb the stairs to the fort and go in through the fog. The big demon in the yard is one you have met, and you needn’t fight it: another fog leads out to the cliffs, and the last one is along them. Past that one, don’t linger on the upper floors: the demon’s tongue breaks them up. On the ground, go for the old wound where a blade is stuck. Once it topples, its head is in reach.',
                ),
            ),
            orElsewhere(
                demon(
                    'old-hero',
                    'Beat the demon of the Shrine of Storms, part 2',
                    object(SHRINE_2, 1997),
                    'From the second archstone, a reaper waits in the hall with the altar: shoot it from the passage. The plate behind the altar opens the door to the cliffs. Each reaper calls the shadows near it, so kill it and most of them stop. The demon past the last fog sees nothing and goes by sound: walk, never run, and wear the Thief’s Ring if you found it in part 1 of the palace.',
                ),
            ),
            orElsewhere(
                demon(
                    'storm-king',
                    'Beat the archdemon of the Shrine of Storms, part 3',
                    object(SHRINE_3, 1996),
                    'From the third archstone, go out through the fog and keep the drop on your left: a sword stands in the ground at the far end. Take it in hand, for its swing carries up into the sky. Smaller flyers come first, and a ruined hut is cover from what they throw.',
                ),
            ),
        ]),
        freely('latria', 'Tower of Latria, parts 1 to 3', [
            orElsewhere(goTo('latria', 4, any(story('arrowMachine'), beaten('fools-idol')), 'From the Nexus, touch the archstone to the Tower of Latria. It stands higher than the others.')),
            orElsewhere(
                opened(
                    'arrowMachine',
                    'fools-idol',
                    'Stop the great statue in the Tower of Latria, part 1',
                    object(LATRIA_1, 1100),
                    'From the cell you arrive in, look for keys on the walls: each opens the stairs to another floor. On the ground floor a great statue shoots arrows by the dozen, and the Warden’s Key lies right in front of it, so reach in between two volleys. That key’s gates lead round to the lever at its back.',
                ),
            ),
            opened(
                'reviverDead',
                'fools-idol',
                'Stop the demon of Latria from coming back',
                person(REVIVER),
                'From the great statue, leave the church alone for now: its demon comes back each time it falls, for as long as somebody high in the tower to the east lives. Go up the spiral stairs on that side and kill them.',
            ),
            demon(
                'fools-idol',
                'Beat the demon of the Tower of Latria, part 1',
                object(LATRIA_1, 1999),
                'From the great statue, take the wide steps up to the church with your shield raised, for a phantom with a crossbow is waiting. The fog is at the door. Once whoever was in the east tower is dead, its demon stays down.',
            ),
            orElsewhere(
                opened(
                    'firstChain',
                    'maneater',
                    'Break the first chain in the Tower of Latria, part 2',
                    person(CHAINS.first),
                    'From the second archstone, cross to the first of the small towers. A great heart blocks the middle tower’s stairs, and two chains hold it up, each kept by four prisoners chanting at the top of a small tower. Kill the four at the top of this one, and its chain goes.',
                ),
            ),
            opened(
                'secondChain',
                'maneater',
                'Break the second chain in the Tower of Latria, part 2',
                person(CHAINS.second),
                'From the second archstone, go back to the first small tower: an empty cage there is a lift down to the swamp, and the way to the second tower starts from there. Kill the four chanting at its top too, and the heart falls. Leave the man in the locked cage where he is: not everyone locked up here is a friend.',
            ),
            demon(
                'maneater',
                'Beat the demon of the Tower of Latria, part 2',
                object(LATRIA_2, 1998),
                'From the second archstone, go to the middle tower, whose stairs are clear now that the heart is down, and climb to the fog at the top. Past it, keep the fire basin halfway along the bridge between you and the demon.',
            ),
            orElsewhere(
                demon(
                    'old-monk',
                    'Beat the archdemon of the Tower of Latria, part 3',
                    object(LATRIA_3, 1997),
                    'From the third archstone, the only way is up a spiral stair, and two jailers stronger than part 1’s patrol it. Fight each from round the curve, where its spells can’t follow. The fog is by the top. The phantom behind it rushes you: guard, answer with a quick hit or two, and step away. When lights gather round it, forget attacking and roll.',
                ),
            ),
        ]),
        freely('valley', 'Valley of Defilement, parts 1 to 3', [
            orElsewhere(goTo('valley', 5, beaten('leechmonger'), 'From the Nexus, touch the archstone to the Valley of Defilement.')),
            orElsewhere(
                demon(
                    'leechmonger',
                    'Beat the demon of the Valley of Defilement, part 1',
                    object(VALLEY_1, 1999),
                    'From its archstone, the planks go up, then down through scaffolds that can break under you. Bring something that burns, and a Widow’s Lotus: the rats on the way carry plague. One plank stands on end; push it over and it is the bridge to them. More bridges and ramps lead on down to the fog. What lives there heals itself, so hurt it fast. The walkway above keeps you clear of its arms, though not of everything it throws.',
                ),
            ),
            orElsewhere(
                demon(
                    'dirty-colossus',
                    'Beat the demon of the Valley of Defilement, part 2',
                    object(VALLEY_2, 1998),
                    'From the second archstone, follow the cliff’s edge to where you can jump down. There is no way back up, and the swamp below poisons and slows you all the way over, so bring Royal Lotus. The camp on the far side has a drawbridge: lower it, and after a death you can walk there dry. The fog is in that camp. Its demon burns well.',
                ),
            ),
            orElsewhere(
                demon(
                    'maiden-astraea',
                    'Beat the archdemon of the Valley of Defilement, part 3',
                    object(VALLEY_3, 1997),
                    'From the third archstone, drop from ledge to ledge down to the fog. The path past it splits round a high rim. Keep off the edge, for the water below brings plague and a crowd. A knight holds the left-hand way; magic is wasted on him, and one of his blows can end it. With him down, wade across to the one he was guarding, and talk before you raise a weapon.',
                ),
            ),
        ]),
        freely('palace_on', 'Boletarian Palace, parts 2 to 4', [
            demon(
                'tower-knight',
                'Beat the demon of Boletarian Palace, part 2',
                object(PALACE_2, 1998),
                'From the second archstone, this part has been open since the first demon: come back for it whenever you like. Each tower on the wall is shelter from the dragon, so set off for the next one just behind its fire. Past the fog, archers line the walls round the yard, and steps on either side lead up to them. Once they are dead you can stay up there and shoot from cover, or fight on the ground from behind the demon, at its heels, until it falls.',
            ),
            opened(
                'bigGate',
                'penetrator',
                'Raise the big gate in Boletarian Palace, part 3',
                object(PALACE_3, 1450),
                'From the third archstone, the fog lets you by once an archdemon is beaten, the last demon of any other world. The big gate comes down ahead of you, so go round on the right: past the boulder, through the next fog and over the roofs, to the lever that raises it for good.',
            ),
            demon(
                'penetrator',
                'Beat the demon of Boletarian Palace, part 3',
                object(PALACE_3, 1997),
                'From the archstone of part 3, go through the big gate to the great stairs. The three red-eyed knights at the foot of them needn’t be fought up close: the upper level looks down on them. The fog is at the top. Its demon’s sword goes through pillars, so they are no cover; keep moving, and hit it from afar after each swing.',
            ),
            step(
                'palace_end',
                'Beat the archdemon of Boletarian Palace, part 4',
                object(PALACE_4, 1996),
                story('palaceEnd'),
                'From the last archstone, go in with your shield up: archers sit on the dead dragon, and the three phantoms behind it are far worse together than alone. Higher up, a living dragon burns the stairs. You can shoot it, with a great many arrows, or run past between two breaths. One more phantom stands in the narrow way to the lift, and the last fog is at the top.',
            ),
        ]),
        chapter(
            'below',
            'Under the Nexus',
            [
                {
                    ...step(
                        'below',
                        'Let the Maiden in Black lead you down',
                        person(PLACES.maiden),
                        story('below'),
                        'From the floor of the Nexus, the way on is the Maiden in Black, and it leads to the end of this game. If she will still sell you levels, buy them before you follow her. The next game takes your keys away, and the people you freed need freeing again.',
                        [{ icon: personPictureId('maiden-in-black') }],
                    ),
                    revealWhen: FIVE_WORLDS,
                },
            ],
            FIVE_WORLDS,
        ),
    ],
};
