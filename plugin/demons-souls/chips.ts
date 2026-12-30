import type { Catalogue, Condition } from '@mabelguide/sdk';
import { PART_DEMON } from './archstones.js';
import { beatenFlag, DES_BOSSES, foughtFlag } from './manual.js';
import type { DesBoss } from './manual-text.js';
import { areaToPlace } from './places.js';
import { story } from './story-marks.js';
import { PAST_THE_ARCHSTONES } from './nexus.js';
import { FIVE_WORLDS } from './walkthrough.js';

/*
 * What the chat offers to ask, by the save. Each names only what the app has shown by then, and asks that the answer do the
 * same. The app shows four at most, its own among them: the most pressing come first.
 */

/* at the title no counters are sent */
const IN_PLAY: Condition = { counter: 'soulLevel', gte: 1 };
const IS_OVER = story('below');
const beaten = (boss: DesBoss): Condition => ({ flag: beatenFlag(boss) });

/** A demon whose fight was begun, still to beat, in the part the player is in. */
const FACED: Condition = {
    any: [...PART_DEMON].flatMap(([area, boss]): Condition[] => [{ all: [{ at: areaToPlace(area).id }, { flag: foughtFlag(boss) }, { not: beaten(boss) }] }]),
};
const PAST_THE_FIRST: readonly DesBoss[] = DES_BOSSES.filter(boss => boss !== 'phalanx');

const UNSEEN = 'Name no demon or person I haven’t met yet.';
const HERE = 'In Demon’s Souls (the PlayStation 3 original) I am in {location}';

export const CHIPS: Catalogue['chips'] = [
    {
        id: 'before_the_end',
        label: 'Anything to do before the end?',
        prompt: `${HERE} and every world’s last demon is beaten, but I have not gone below the Nexus. What should I finish first, given what my save says is done and not done? ${UNSEEN}`,
        when: { all: [IN_PLAY, FIVE_WORLDS, { not: IS_OVER }] },
    },
    {
        id: 'this_demon',
        label: 'How do I beat this demon?',
        prompt: `${HERE}, soul level {counter:soulLevel}. I have faced this part’s demon and not beaten it. How do I beat it with what I am carrying and wearing? Give me the safest way first. ${UNSEEN}`,
        when: { all: [IN_PLAY, FACED] },
    },
    {
        id: 'which_world',
        label: 'Which world first?',
        prompt: `${HERE}, soul level {counter:soulLevel}. All five archstones are open and I have beaten only the first demon of Boletarian Palace. Which world suits what I am carrying, and what should I bring? ${UNSEEN}`,
        when: { all: [IN_PLAY, PAST_THE_ARCHSTONES, { not: { any: PAST_THE_FIRST.map(beaten) } }] },
    },
    {
        id: 'the_way_there',
        label: 'How do I get there from here?',
        prompt: `${HERE}. Missions says where to go next. How do I get there from here, and what is in the way? ${UNSEEN}`,
        when: { all: [IN_PLAY, { not: IS_OVER }] },
    },
    {
        id: 'which_stat',
        label: 'Which stat should I raise next?',
        /* no cost to say once every stat is at its most, and then the app offers none */
        prompt: `${HERE} at soul level {counter:soulLevel}, with {counter:souls} souls; the next level costs {counter:expStep}. Going by my stats and what is in my hands, which stat should I raise next, and why? ${UNSEEN}`,
        /* the Maiden in Black sells none before */
        when: { all: [IN_PLAY, beaten('phalanx')] },
    },
];
