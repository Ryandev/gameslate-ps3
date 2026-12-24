import { describe, expect, it } from 'vitest';
import { levelCost, nextLevelCost, STAT_MOST } from './level-cost.js';

/* the stats' sum after the raise: a level is that less 80 */
const SUM_AT_LEVEL_0 = 80;

describe('DES-38: what the next level costs', () => {
    /* run dslv01: "Souls Required" on the game's own level-up screen, a level bought between each two */
    const ON_SCREEN = [
        657, 673, 690, 707, 724, 741, 758, 775, 793, 811, 829, 847, 1039, 1238, 1445, 1660, 1883, 2114, 2353, 2601, 2857, 3122, 3396, 3678,
    ];
    it.each(ON_SCREEN.map((cost, i) => [i + 1, cost] as const))('level %i costs what the level-up screen asked, %i', (level, cost) =>
        expect(levelCost(SUM_AT_LEVEL_0 + level)).toBe(cost));

    /* run des08, the same screen before and after a level */
    it.each([[117, 85_381], [118, 87_034]])('level %i costs what the level-up screen asked, %i', (level, cost) =>
        expect(levelCost(SUM_AT_LEVEL_0 + level)).toBe(cost));

    it('counts from the sum of the eight stats, one up', () => expect(nextLevelCost([10, 10, 10, 10, 10, 10, 10, 11])).toBe(673));

    it('has none once every stat is at its most, and one while any is not', () => {
        const most = Array.from({ length: 8 }, () => STAT_MOST);
        expect(nextLevelCost(most)).toBeUndefined();
        expect(nextLevelCost([...most.slice(1), STAT_MOST - 1])).toBe(levelCost(STAT_MOST * 8));
    });

    it('works in the 32-bit floats the game does: a cost doubles would put a soul lower', () => {
        const double = (sum: number) => Math.round((0.02 * (sum - 92) + 0.1) * sum * sum + 1);
        const apart = Array.from({ length: 700 }, (_, i) => 93 + i).filter(sum => levelCost(sum) !== double(sum));
        expect(apart[0]).toBeGreaterThan(300);
    });
});
