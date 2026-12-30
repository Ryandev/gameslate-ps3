import type { Condition } from '@mabelguide/sdk';
import type { ErrandPerson, StoryMark } from './story-marks.js';

/*
 * What the state's flags on the story are called, and what each says. It imports no values, so the manual, the places and the
 * readers can all start from it.
 */

/** The flag that says one of the people with an errand may be named (story-marks.ts, knownFlags). */
export const knownFlag = (who: ErrandPerson): string => `known-${who}`;
/** Someone the player has come near since the save was loaded, or whose errand the game's own flags show begun. */
export const known = (who: ErrandPerson): Condition => ({ flag: knownFlag(who) });

/** The flag a mark of the story sets in the state (story-marks.ts reads it). */
export const storyFlag = (id: StoryMark): string => `story-${id}`;
/** Something the story keeps, as a condition. */
export const story = (id: StoryMark): Condition => ({ flag: storyFlag(id) });

/** A world, by its area words' top byte → the flag that says the player has been there. The game keeps these for every world at once. */
export const WORLD_VISITED: ReadonlyMap<number, number> = new Map([
    [2, 8084],
    [3, 8085],
    [4, 8086],
    [5, 8087],
    [6, 8088],
]);
export const visitedFlag = (world: number): string => `visited-${world}`;
/** Been to a world, whichever part of it. */
export const visited = (world: number): Condition => ({ flag: visitedFlag(world) });
/** Been to any world: past the Tutorial, whatever became of the Nexus's own flags. */
export const visitedAny: Condition = { any: [...WORLD_VISITED.keys()].map(visited) };
