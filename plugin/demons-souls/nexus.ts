import { guardNotNull, type Condition } from '@mabelguide/sdk';
import type { DesBoss } from './manual-text.js';
import { story, visited } from './known.js';
import { beatenFlag } from './manual.js';
import { DES_BLOCKS, worldOf } from './places.js';

/*
 * The archstones of the Nexus, each by the world it leads to. The disc says which is which: the Nexus's script stands the player
 * at the stone's object as it warps them to that world (scripts.test.ts). The sixth, for a world the game leaves out, has no pin.
 */

export const NEXUS = 0x01000000;

const beaten = (boss: DesBoss): Condition => ({ flag: beatenFlag(boss) });

/** The Monumental heard out, by its own flag or any demon past the first: every archstone is open. */
export const PAST_THE_ARCHSTONES: Condition = {
    any: [story('archstones'), beaten('armor-spider'), beaten('fools-idol'), beaten('adjudicator'), beaten('leechmonger')],
};

export interface NexusStone {
    readonly pinId: string;
    /** the object the disc's map file places */
    readonly object: number;
    /** the world it leads to, by its area words' top byte */
    readonly world: number;
    readonly name: string;
    /** the world's parts, by their places' ids, the one the player first arrives in first */
    readonly parts: readonly [string, ...string[]];
    /** when its name may be told; none for the palace's, open from the first */
    readonly revealWhen?: Condition;
}

const FIRST_OPEN = 2;

function stone(object: number, world: number): NexusStone {
    const [first, ...later] = DES_BLOCKS.filter(b => worldOf(b.area) === world);
    const name = first?.levels[0];
    guardNotNull(first, `no world ${world}`);
    guardNotNull(name, `no name for world ${world}`);
    return {
        pinId: `archstone-to-${world}`,
        object,
        world,
        name,
        parts: [first.id, ...later.map(b => b.id)],
        ...(world === FIRST_OPEN ? {} : { revealWhen: { any: [PAST_THE_ARCHSTONES, visited(world)] } }),
    };
}

export const NEXUS_STONES: readonly NexusStone[] = [stone(1000, 2), stone(1001, 3), stone(1002, 4), stone(1003, 5), stone(1004, 6)];
