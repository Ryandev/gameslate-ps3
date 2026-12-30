import type { Condition } from '@mabelguide/sdk';
import type { DesBoss } from './manual-text.js';
import { beatenFlag } from './manual.js';
import type { MsbPart } from './tools/files.js';

/*
 * The archstones on the worlds' maps: the one the player arrives at, there from the start, and the one that stands where
 * a part's demon fell. The game's own scripts draw that one only once the demon's flag is set, so its pin waits on
 * the same flag: before, a pin would say where the demon is. (The Nexus's, which lead to the worlds, are in nexus.ts; the
 * Tutorial's comes and goes by other rules and has no pin.)
 */

/** The objects the disc places: the model of each. */
const ARRIVAL = 'o0301';
const LEFT_BY_DEMON = 'o0300';

/** The demon of each part, by its area word: the part's script sets that demon's flag (scripts.test.ts). The palace's
 * last part isn't here, so its stone has no pin: the app leaves that demon out (manual.ts). */
export const PART_DEMON: ReadonlyMap<number, DesBoss> = new Map<number, DesBoss>([
    [0x02000000, 'phalanx'],
    [0x02010000, 'tower-knight'],
    [0x02020000, 'penetrator'],
    [0x03010000, 'adjudicator'],
    [0x03020000, 'old-hero'],
    [0x03030000, 'storm-king'],
    [0x04000000, 'fools-idol'],
    [0x04010000, 'maneater'],
    [0x04020000, 'old-monk'],
    [0x05000000, 'leechmonger'],
    [0x05010000, 'dirty-colossus'],
    [0x05020000, 'maiden-astraea'],
    [0x06000000, 'armor-spider'],
    [0x06010000, 'flamelurker'],
    [0x06020000, 'dragon-god'],
]);

/** The number of the stone a world's first part has; its next part's is one more, and so on. */
const LEFT_BY_FIRST = 1975;
const partOf = (area: number): number => (area >>> 16) & 0xff;

/** When an object is an archstone a map pins: the pin's id, and what hides it. The id is that part's alone: a
 * waypoint is kept by it, and one set to a stone in one part would show the hidden one in another. */
export function archstoneOf(area: number, { model, id }: Pick<MsbPart, 'model' | 'id'>): { readonly id: string; readonly hiddenWhen?: Condition } | undefined {
    const demon = PART_DEMON.get(area);
    if (demon === undefined) return undefined;
    if (model === ARRIVAL) return { id: `archstone-arrival-${area.toString(16)}` };
    if (model === LEFT_BY_DEMON && id === LEFT_BY_FIRST + partOf(area))
        return { id: `archstone-left-${area.toString(16)}`, hiddenWhen: { not: { flag: beatenFlag(demon) } } };
    return undefined;
}
