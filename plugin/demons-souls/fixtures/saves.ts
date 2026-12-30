import { GameStateSchema, type GameState } from '@mabelguide/sdk';
import { CATEGORY } from '../addresses.js';
import { DES_KEYS } from '../items.js';
import { desSource } from '../source.js';
import { fakeDesGuest, fakeDesMemory, type FakeDes } from './fake-des.js';

export const NEXUS = 0x01000000;
const FAR = [500, 0, 500, 0] as const;

/** One save played on: each step's state, from the one session. */
export function playedOn(...steps: FakeDes[]): GameState[] {
    let now = fakeDesMemory(new Map());
    const session = desSource.createSession({ ...now, read: (at, length) => now.read(at, length) });
    return steps.map(f => {
        now = fakeDesMemory(fakeDesGuest({ stand: FAR, ...f }));
        return GameStateSchema.parse(session?.poll());
    });
}

/** A flag as the game numbers it: its world, by the area word's top byte, and its number. */
export type Told = readonly [world: number, flag: number];
export interface Save extends FakeDes {
    readonly told?: readonly Told[];
    /** key items held, by the pack's own ids */
    readonly keys?: readonly string[];
}

/** What the app is sent of a save, wherever the player is: a world's own flags lie in play there, and in its bank from elsewhere. */
export function stateOf({ told = [], keys = [], ...f }: Save): GameState {
    const area = f.area ?? NEXUS;
    /* every world's own numbers, 0 to 3199, are swapped on a load */
    const here = told.filter(([world, flag]) => flag >= 3200 || world === area >>> 24);
    const records = keys.map(key => {
        const [id] = DES_KEYS.find(([, name]) => name === key) ?? [];
        if (id === undefined) throw new Error(`no key ${key}`);
        return [CATEGORY.goods, id, 1] as const;
    });
    const [state] = playedOn({ ...f, area, eventFlags: here.map(([, flag]) => flag), worldFlags: told.filter(t => !here.includes(t)), records });
    if (!state) throw new Error('no read');
    return state;
}
