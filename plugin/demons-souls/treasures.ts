import type { Bytes, Condition } from '@mabelguide/sdk';

/*
 * What the game remembers of a treasure taken: the event flag numbered as the thing it lies on is (runs des18 and
 * des19: README, Verification). Most of those flags belong to the world in play and are swapped on a load, and two
 * worlds use the same numbers, so each world's go to the app as a flag set of its own: another world's pins are
 * unknown, never "not taken".
 */

/** The flags the app is sent: every treasure's is among them, and the people's states are past them. */
const FIRST_FLAG = 10_240;
const PAST_LAST = 14_400;

/** The worlds whose blocks the maps draw, by the top byte of their area words. */
const WORLDS = [1, 2, 3, 4, 5, 6, 8] as const;

const setOf = (area: number): string => `treasures-${area >>> 24}`;
export const TREASURE_SETS: readonly string[] = WORLDS.map(w => setOf(w * 2 ** 24));

/** The world in play's treasure flags, as the state carries them. */
export const treasureFlags = (area: number, flags: Bytes): Record<string, number[]> => ({
    [setOf(area)]: Array.from({ length: (PAST_LAST - FIRST_FLAG) >> 3 }, (_, i) => flags.readUInt8((FIRST_FLAG >> 3) + i)),
});

/** Whether a number is a treasure's: one the disc marks as not to be had is numbered otherwise. */
export const isTreasureFlag = (flag: number): boolean => flag >= FIRST_FLAG && flag < PAST_LAST;

/** When a treasure has been taken, by its flag. */
export function takenWhen(area: number, flag: number): Condition {
    if (!isTreasureFlag(flag)) throw new Error(`flag ${flag} is no treasure's`);
    return { bit: { set: setOf(area), index: (flag - FIRST_FLAG) >> 3, mask: 1 << (flag & 7) } };
}
