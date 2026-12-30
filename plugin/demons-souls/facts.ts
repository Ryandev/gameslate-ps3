import { createEvaluationContext, evaluate, findNextStep, type Catalogue, type GameState } from '@mabelguide/sdk';
import { DES_BOSSES, beatenFlag } from './manual.js';
import { DES_BOSS_TEXT } from './demon-text.js';
import { STORY_MARKS, story } from './story-marks.js';
import { PAST_THE_ARCHSTONES } from './nexus.js';
import { FIVE_WORLDS } from './walkthrough.js';

/*
 * What the chat is told of how far the save has got, beside where the player is and what they carry (pack.ts). The app drops a
 * line that names something the player hasn't seen, so what is ahead is a line of its own, and each sentence of the way to it: a thing to
 * bring that the player hasn't got yet costs that sentence alone.
 */

const listed = (what: string, names: readonly string[]): string[] => (names.length > 0 ? [`${what}: ${names.join('; ')}`] : []);

const sentences = (text: string): string[] => text.split(/(?<=[.?!]) (?=\p{Lu})/u);

function behind(state: GameState, catalogue: Catalogue): string[] {
    const met = (when: Parameters<typeof evaluate>[0]): boolean => evaluate(when, state, createEvaluationContext(catalogue, state)) === 'met';
    const people = catalogue.missions.filter(m => m.revealWhen !== undefined && met(m.revealWhen));
    const [done, lost] = [people.filter(m => m.done && met(m.done)), people.filter(m => m.failed && met(m.failed) && !(m.done && met(m.done)))];
    return [
        met(PAST_THE_ARCHSTONES)
            ? 'All five archstones are open: the worlds can be done in any order'
            : 'Only the Boletarian Palace’s archstone is open; the other four open once its first demon is beaten and the Monumental has been heard out',
        ...listed('Demons beaten', [
            ...DES_BOSSES.filter(boss => state.flags[beatenFlag(boss)] === true).map(boss => DES_BOSS_TEXT[boss].title),
            ...(met(story('palaceEnd')) ? ['the last demon of Boletarian Palace'] : []),
        ]),
        ...listed('Side Quests done', done.map(m => m.title)),
        ...listed('Side Quests that can’t be done any more', lost.map(m => m.title)),
        ...listed('Side Quests begun or found, not done', people.filter(m => !done.includes(m) && !lost.includes(m)).map(m => m.title)),
    ];
}

/** Each world's own next step: the player picks which to go on with. */
function openWays(state: GameState, catalogue: Catalogue): string[] {
    const ctx = createEvaluationContext(catalogue, state);
    if (evaluate(PAST_THE_ARCHSTONES, state, ctx) !== 'met') return [];
    return (catalogue.walkthrough?.chapters ?? []).flatMap(({ title, revealWhen, steps }) => {
        if (!revealWhen || evaluate(revealWhen, state, ctx) !== 'met') return [];
        const left = steps.filter(s => s.done && evaluate(s.done, state, ctx) !== 'met');
        const [next] = left;
        return [`${title}: ${next ? `${steps.length - left.length} of ${steps.length} steps done, now "${next.title}"` : 'done'}`];
    });
}

function ahead(state: GameState, catalogue: Catalogue): string[] {
    const { walkthrough } = catalogue;
    const ctx = createEvaluationContext(catalogue, state);
    const next = walkthrough && findNextStep(walkthrough, state, ctx);
    return [
        ...(evaluate(FIVE_WORLDS, state, ctx) === 'met' ? [] : ['The end of the game isn’t open yet: say nothing of how it ends, or of who waits there']),
        ...(next ? [`Missions’ next step: "${next.step.title}"`, 'The way to that step:', ...sentences(next.step.text ?? '')] : []),
    ];
}

/** Nothing while the story isn't read: at the title, or with that group of reads off. */
export function describeSave(state: GameState, catalogue: Catalogue): string[] {
    const isRead = Object.keys(STORY_MARKS).some(id => state.flags[`story-${id}`] !== undefined);
    return isRead ? [...behind(state, catalogue), ...openWays(state, catalogue), ...ahead(state, catalogue)] : [];
}
