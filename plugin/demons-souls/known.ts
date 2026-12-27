import type { Condition } from '@gameslate/sdk';
import type { ErrandPerson } from './story-marks.js';

/** The flag that says one of the people with an errand may be named (story-marks.ts, knownFlags). */
export const knownFlag = (who: ErrandPerson): string => `known-${who}`;
/** Someone the player has come near since the save was loaded, or whose errand the game's own flags show begun. */
export const known = (who: ErrandPerson): Condition => ({ flag: knownFlag(who) });
