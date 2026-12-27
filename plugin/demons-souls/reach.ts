import type { Bytes, Condition } from '@gameslate/sdk';
import { PART_DEMON } from './archstones.js';
import { eventFlagSet } from './fights.js';
import { beatenFlag } from './manual.js';
import { areaToPlace, worldOf } from './places.js';

/*
 * Which parts the player has reached: what the enemy list's filter by area may name (enemies.ts). The game keeps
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

/** Been to any world: past the Tutorial, whatever became of the Nexus's own flags. */
export const visitedAny: Condition = { any: [...WORLD_VISITED.keys()].map(world => ({ flag: visitedFlag(world) })) };

const ONE_PART = 0x10000;

/* the Tutorial's first part, where a game starts */
const START = 0x08000000;

/** When a part, by its area word, has been reached; none for the Nexus and the Tutorial's first. The game keeps no such flag for the
 * Tutorial's later parts, which come before every world: the player is there now, or has been to a world. */
export function reachedWhen(area: number): Condition | undefined {
    const before = PART_DEMON.get(area - ONE_PART);
    if (before !== undefined) return { flag: beatenFlag(before) };
    if (worldOf(area) === worldOf(START) && area !== START) return { any: [{ at: areaToPlace(area).id }, visitedAny] };
    return WORLD_VISITED.has(worldOf(area)) ? { flag: visitedFlag(worldOf(area)) } : undefined;
}
