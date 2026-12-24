/*
 * What the next soul level costs: the game's own sum, as its level-up screen has it ("Souls Required").
 * The routine is at 0x00227608 in the pinned build and takes the eight stats' sum after the raise; its four numbers
 * are row 200 of the game's `calccorrectgraph.param`. Read there, and held against that screen at every level
 * from 1 to 24 and at two past 100 (README, Verification, runs dslv01 and des08).
 */

const CURVE = {
    /** the sum past which the slope itself climbs */
    turn: 92,
    slope: 0.1,
    steeper: 0.02,
    base: 1,
} as const;

/* the routine works in 32-bit floats, which shows past level 260: each step is rounded where the game rounds it */
const f32 = Math.fround;

/** The souls the level that takes the stats to `sum` costs. */
export function levelCost(sum: number): number {
    const past = f32(Math.max(0, sum - CURVE.turn));
    const slope = f32(past * f32(CURVE.steeper) + f32(CURVE.slope));
    /* a half goes up: the game adds one and cuts */
    return Math.trunc(f32(f32(slope * f32(sum * sum) + CURVE.base) + 0.5));
}

/** The most a stat goes to. */
export const STAT_MOST = 99;

/** What the next level costs someone with these stats; none once every stat is at its most. */
export function nextLevelCost(stats: readonly number[]): number | undefined {
    if (stats.every(s => s >= STAT_MOST)) return undefined;
    return levelCost(stats.reduce((a, b) => a + b, 0) + 1);
}
