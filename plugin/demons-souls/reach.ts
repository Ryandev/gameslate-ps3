import type { Bytes, Condition } from '@gameslate/sdk';
import { PART_DEMON } from './archstones.js';
import { eventFlagSet } from './fights.js';
import { beatenFlag } from './manual.js';
import { worldOf } from './places.js';

/*
 * Which parts the player has reached: what a filter by area may name, once the app has one (gameslate#458). The game keeps
 * one flag a world, set by every part's script of that world as it loads; a later part opens only past the
 * demon of the part before it. Numbers only, checked by scripts.test.ts with DES_SCRIPTS set.
 */

/** A world, by its area words' top byte → the flag that says the player has been there. The game keeps these for every world at once. */
export const WORLD_VISITED: ReadonlyMap<number, number> = new Map([
    [2, 8084],
    [3, 8085],
    [4, 8086],
    [5, 8087],
    [6, 8088],
]);

const visitedFlag = (world: number): string => `visited-${world}`;

/** Each world: been to, or not. */
export const visitedFlags = (flags: Bytes): Record<string, boolean> =>
    Object.fromEntries([...WORLD_VISITED].map(([world, flag]) => [visitedFlag(world), eventFlagSet(flags, flag)]));

const ONE_PART = 0x10000;

/** When a part, by its area word, has been reached; none for the Nexus's and the Tutorial's, there from the start. */
export function reachedWhen(area: number): Condition | undefined {
    const before = PART_DEMON.get(area - ONE_PART);
    if (before !== undefined) return { flag: beatenFlag(before) };
    return WORLD_VISITED.has(worldOf(area)) ? { flag: visitedFlag(worldOf(area)) } : undefined;
}
