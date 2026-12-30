import type { Bytes } from '@mabelguide/sdk';
import { WORLD_FLAG_COUNT, WORLD_FLAGS_STRIDE } from './addresses.js';
import { PART_DEMON } from './archstones.js';
import type { DesBoss } from './manual-text.js';
import { worldOf } from './places.js';

/*
 * When the fight with a demon has begun, or its opening scene has shown it: from there on naming it gives little away.
 * Event flags the disc's own scripts set (numbers only, checked by scripts.test.ts with DES_SCRIPTS set): as the
 * demon's opening scene starts or ends, as its long health bar comes up, or where neither leaves one, as its fog is passed. The Old Monk's and the
 * Old Hero's scenes play before the fog of their fight.
 */
export interface FightBegun {
    /** any of these set says so; one under WORLD_FLAG_COUNT is the demon's world's own */
    readonly flags: readonly number[];
    /** whether the game keeps it; the others the part's script clears as the part loads, a death's load too, until the demon is beaten */
    readonly kept: boolean;
}

export const FIGHT_BEGUN: Readonly<Record<DesBoss, FightBegun>> = {
    /* its fog */
    phalanx: { flags: [110], kept: false },
    'tower-knight': { flags: [584], kept: true },
    penetrator: { flags: [1036], kept: true },
    /* its bar */
    'armor-spider': { flags: [113], kept: false },
    flamelurker: { flags: [522], kept: true },
    /* its fog; the second is the wall the first ballista brings down, which the game keeps */
    'dragon-god': { flags: [1050, 6413], kept: false },
    'fools-idol': { flags: [382], kept: false },
    /* its fog */
    maneater: { flags: [523], kept: false },
    'old-monk': { flags: [1030], kept: false },
    /* a second and a half after its bar */
    adjudicator: { flags: [595], kept: true },
    'old-hero': { flags: [1195], kept: true },
    'storm-king': { flags: [1541], kept: false },
    leechmonger: { flags: [162], kept: true },
    /* its bar */
    'dirty-colossus': { flags: [537], kept: false },
    'maiden-astraea': { flags: [1030], kept: true },
};

/** Whether event flag `n` is set: bit (n & 7) of byte (n >> 3). */
export function eventFlagSet(flags: Bytes, n: number): boolean {
    return ((flags.readUInt8(n >> 3) >> (n & 7)) & 1) === 1;
}

/** The flags as a read finds them: those in play, and every world's own as the last load left them. */
export interface FlagsRead {
    readonly area: number;
    readonly eventFlags: Bytes;
    readonly worldFlags: Bytes;
}

/** Whether a flag is set as `world` numbers it: its own from its bank while the player is elsewhere. */
export function flagSetIn(world: number, { area, eventFlags, worldFlags }: FlagsRead, flag: number): boolean {
    if (flag >= WORLD_FLAG_COUNT || world === worldOf(area)) return eventFlagSet(eventFlags, flag);
    return eventFlagSet(worldFlags, (world - 1) * WORLD_FLAGS_STRIDE * 8 + flag);
}

/** The demons whose fight the flags say has begun, whichever world the player is in now. */
export const fightsBegun = (read: FlagsRead): DesBoss[] =>
    [...PART_DEMON].filter(([part, boss]) => FIGHT_BEGUN[boss].flags.some(flag => flagSetIn(worldOf(part), read, flag))).map(([, boss]) => boss);
