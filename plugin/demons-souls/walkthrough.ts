import type { Catalogue, Condition } from '@gameslate/sdk';
import type { DesBoss } from './manual-text.js';
import { beatenFlag } from './manual.js';
import { visitedAny } from './reach.js';
import { personPictureId } from './ref-pictures.js';
import { locationOf, PLACES, wayPinId } from './step-places.js';
import { story, type StoryMark } from './story-marks.js';

/*
 * The main way through the game, which Missions says the next step of. A chapter an archstone, as the game has them; past
 * the palace's first demon the player picks the order, and the list's is the easier one, said where it matters. The app
 * takes a chapter for done with its last step, and each world's parts open one after the other, so the last demon of a
 * world always ends its chapter.
 *
 * A step is only what the game keeps: a demon beaten, or a way opened that has to be. Each way counts as open too by
 * whatever can only come after it, so none waits for ever. No title or text names a demon, or anyone the player may not have
 * met: Ref holds those back until their fight. What to do was agreed on by two written guides each; the words are ours.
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
const FIVE_WORLDS = all(beaten('dragon-god'), beaten('old-monk'), beaten('storm-king'), beaten('maiden-astraea'), story('palaceEnd'));
/* any demon past the first proves the four other archstones open */
const PAST_THE_ARCHSTONES = any(story('archstones'), beaten('armor-spider'), beaten('fools-idol'), beaten('adjudicator'), beaten('leechmonger'));
/** A chapter the player may go on with at any time once the archstones are open: listed from then on, with the step they are at in
 * it, whichever world Next leads to. */
const freely = (id: string, title: string, steps: Step[]): Chapter =>
    chapter(id, title, steps.map((s, i) => ({ ...s, revealWhen: steps[i - 1]?.done ?? PAST_THE_ARCHSTONES })), PAST_THE_ARCHSTONES);
const OUT_OF_THE_TUTORIAL = any(story('nexus'), visitedAny, beaten('phalanx'));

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
                'From the first room, there is one way on: the messages on the floor teach the buttons as you go. The fog at the far end hides something far too big for you. Win or lose, you end up in the Nexus.',
            ),
        ]),
        chapter('palace_1', 'Boletarian Palace, part 1', [
            opened(
                'mainGate',
                'phalanx',
                'Raise the main gate',
                object(PALACE_1, 1000),
                'From the archstone, the stairs on the left lead onto the wall. The long bridge past the towers is swept by a dragon: step out, back off as it comes, and its fire clears the soldiers for you. Then run. The lever is down the stairs on the far side.',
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
                'From the floor of the Nexus, the Monumental sits in the highest gallery, up all the stairs. Once you have heard them out, the other four archstones open, and the Maiden in Black will sell you soul levels.',
                [{ icon: personPictureId('monumental') }],
            ),
        ]),
        freely('stonefang', 'Stonefang Tunnel, parts 1 to 3', [
            opened(
                'tunnelGate',
                'armor-spider',
                'Raise the gate in Stonefang Tunnel, part 1',
                object(STONEFANG_1, 1000),
                'From the Nexus, any of the five archstones will do now, in any order. Stonefang Tunnel is the easiest to begin with: most of its miners leave you alone until you hit them. Go in under the thrown rocks and on until a shut gate bars the way. Jump down beside it, and look for the lever. Thrusting weapons get through the miners’ scales.',
            ),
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
                'From the cooled pit, go across and ride the lift down to the fog. The room past it is small, so stay back in the corridor and use a bow or spells from there. A shield that keeps out fire helps.',
            ),
            orElsewhere(
                demon(
                    'flamelurker',
                    'Beat the demon of Stonefang Tunnel, part 2',
                    object(STONEFANG_2, 1998),
                    'From the second archstone, the way on the right comes out at a deep shaft: drop from ledge to ledge, and you skip the lift and most of the tunnels. The fog is at the very bottom. Magic does the most in there, and a shield against fire keeps you alive.',
                ),
            ),
            orElsewhere(
                demon(
                    'dragon-god',
                    'Beat the archdemon of Stonefang Tunnel, part 3',
                    object(STONEFANG_3, 1993),
                    'From the third archstone, a long hallway leads to the fog. Wait behind a pillar until you aren’t watched, then run to the next. Break the rubble in the way, fire both of the great ballistas, and only then go in to strike. Your first archdemon opens part 3 of Boletarian Palace too.',
                ),
            ),
        ]),
        freely('shrine', 'Shrine of Storms, parts 1 to 3', [
            orElsewhere(
                demon(
                    'adjudicator',
                    'Beat the demon of the Shrine of Storms, part 1',
                    object(SHRINE_1, 1998),
                    'From its archstone, climb the stairs to the fort. Go through the yard inside to the second fog, then along the cliffs to the last one. Get down to the floor to fight: hit the blade stuck in its belly until it falls over, then go for the head.',
                ),
            ),
            orElsewhere(
                demon(
                    'old-hero',
                    'Beat the demon of the Shrine of Storms, part 2',
                    object(SHRINE_2, 1997),
                    'From the second archstone, go down to the hall with the altar, and stand on the plate behind it: the door to the cliffs opens. The shadows on the way stop coming once the reaper who calls them is dead. Whoever is past the last fog can’t see: with the Thief’s Ring on, walk, and you won’t be heard.',
                ),
            ),
            orElsewhere(
                demon(
                    'storm-king',
                    'Beat the archdemon of the Shrine of Storms, part 3',
                    object(SHRINE_3, 1996),
                    'From the third archstone, a short way leads out through the fog to the shore. Find the sword stuck in the ground there: swing it, and it reaches what flies above you.',
                ),
            ),
        ]),
        freely('latria', 'Tower of Latria, parts 1 to 3', [
            orElsewhere(
                opened(
                    'arrowMachine',
                    'fools-idol',
                    'Stop the arrow machine in the Tower of Latria, part 1',
                    object(LATRIA_1, 1100),
                    'From the cell you arrive in, look for the keys on the walls and in open cells: each opens the stairs to another floor. The Warden’s Key lies on the ground floor, in front of the great statue that shoots arrows. The gates it opens lead round behind the statue, to the lever that stops it.',
                ),
            ),
            demon(
                'fools-idol',
                'Beat the demon of the Tower of Latria, part 1',
                object(LATRIA_1, 1999),
                'From behind the arrow machine, climb the spiral stairs on the east side first, and kill the one chanting at the top: until then the demon comes back to life. Take the key off the wall there. Then go on to the church, and through the fog.',
            ),
            orElsewhere(
                demon(
                    'maneater',
                    'Beat the demon of the Tower of Latria, part 2',
                    object(LATRIA_2, 1998),
                    'From the second archstone, go out to the small towers and kill those chanting at the top of each of the two that hold a chain: the great heart falls, and the stairs up the middle tower are clear. The fog is at the top. On the narrow bridge past it, the brazier at the end is your cover. Leave the man in the hanging cage where he is: not everyone locked up here is a friend.',
                ),
            ),
            orElsewhere(
                demon(
                    'old-monk',
                    'Beat the archdemon of the Tower of Latria, part 3',
                    object(LATRIA_3, 1997),
                    'From the third archstone, take the spiral stairs. Two phantoms walk them, one after the other; the fog is by the top. Whoever you fight there sends lights after you: roll as they come, and leave healing until they are spent.',
                ),
            ),
        ]),
        freely('valley', 'Valley of Defilement, parts 1 to 3', [
            orElsewhere(
                demon(
                    'leechmonger',
                    'Beat the demon of the Valley of Defilement, part 1',
                    object(VALLEY_1, 1999),
                    'From its archstone, climb down through the scaffolds, minding boards that give way, and push over the planks that make a bridge. The fog is past the rats. You can fight from the ledge above, out of its reach: arrows and fire do the most.',
                ),
            ),
            orElsewhere(
                demon(
                    'dirty-colossus',
                    'Beat the demon of the Valley of Defilement, part 2',
                    object(VALLEY_2, 1998),
                    'From the second archstone, keep along the cliff’s edge until you can drop into the swamp. It poisons and slows you, so bring Royal Lotus, and keep to the planks where there are any. On the far side, lower the drawbridge: it is a dry way back. The fog is at the end of the camp there. Fire does the most past it.',
                ),
            ),
            orElsewhere(
                demon(
                    'maiden-astraea',
                    'Beat the archdemon of the Valley of Defilement, part 3',
                    object(VALLEY_3, 1997),
                    'From the third archstone, climb down to the fog. Past it, follow the path round, out of the swamp below, to the knight who guards the way. He is slow: strike after one of his heavy blows. Arrows can also reach past him from afar.',
                ),
            ),
        ]),
        freely('palace_on', 'Boletarian Palace, parts 2 to 4', [
            demon(
                'tower-knight',
                'Beat the demon of Boletarian Palace, part 2',
                object(PALACE_2, 1998),
                'From the second archstone, run from tower to tower along the wall between the dragon’s breaths, or take the passage under it. Past the fog, climb the steps and kill the crossbowmen first. Then go for its ankles to bring it down, and for the head while it lies there. This part has been open since the first demon: come back for it whenever you like.',
            ),
            opened(
                'bigGate',
                'penetrator',
                'Raise the big gate in Boletarian Palace, part 3',
                object(PALACE_3, 1450),
                'From the third archstone, the fog lets you by once an archdemon is beaten, the last demon of any other world. The big gate comes down ahead of you, so go round on the right, past the boulder and up, to the lever that raises it for good.',
            ),
            demon(
                'penetrator',
                'Beat the demon of Boletarian Palace, part 3',
                object(PALACE_3, 1997),
                'From the archstone of part 3, go through the big gate and on to the great stairs. Three red-eyed knights stand before them: a bow from the ledge above thins them out. The fog is at the top. Keep your distance in there, and use spells if you have them.',
            ),
            step(
                'palace_end',
                'Beat the archdemon of Boletarian Palace, part 4',
                object(PALACE_4, 1996),
                story('palaceEnd'),
                'From the last archstone, draw out the three phantoms past the dead dragon one at a time. A blue dragon then guards the stairs: shoot it while it breathes, from the right-hand side, where its fire doesn’t reach. The lift at the end goes up to the last fog.',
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
                        'From the floor of the Nexus, with all five worlds done, speak with the Maiden in Black. First finish whatever you still want to do: she sells no more levels once she has led you down.',
                        [{ icon: personPictureId('maiden-in-black') }],
                    ),
                    revealWhen: FIVE_WORLDS,
                },
            ],
            FIVE_WORLDS,
        ),
    ],
};
