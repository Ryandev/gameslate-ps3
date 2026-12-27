import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fakeMenu, menuRed } from '../fixtures/fake-chr.js';
import { DES_CALLOUTS, DES_ON_SCREEN, DES_SCREEN } from '../on-screen-text.js';
import { SCREEN_PIECES, SLOTS, screenDrawn, type Box } from './on-screen.js';

describe('DES-65: the picture of the game’s screen', () => {
    it('lays each piece where it goes, from the sheet it is on, and nothing between', () => {
        const drawn = screenDrawn(fakeMenu());
        const red = (x: number, y: number) => Math.round(((drawn.pixels[(y * drawn.width + x) * 4] ?? 0) * 31) / 255);
        const of = menuRed;
        expect([drawn.width, drawn.height]).toEqual([DES_SCREEN.width, DES_SCREEN.height]);
        const middle = ([left, top]: readonly [number, number]) => red(left + 40, top + 60);
        expect([middle(SLOTS.magic), middle(SLOTS.item), middle(SLOTS.left), middle(SLOTS.right)]).toEqual([of('icon20'), of('icon10'), of('icon00'), of('icon00')]);
        expect([red(300, 71), red(100, 105), red(1025, 657)]).toEqual([of('menu08'), of('menu00'), of('menu11')]);
        expect(red(640, 300)).toBe(5);
    });
    it('says which sheet an archive lacks', () => expect(() => screenDrawn(fakeMenu('menu00'))).toThrow(/menu00/));
    it('stands each number beside a piece, never on one, and clear of the other numbers on a phone', () => {
        /* a number's width on a phone's picture, in the game's pixels */
        const NUMBER = 105;
        const away = ([x, y]: readonly [number, number]) => Math.min(...SCREEN_PIECES.map(({ to: [l, t, r, b] }) => Math.hypot(Math.max(l - x, 0, x - r), Math.max(t - y, 0, y - b))));
        const numbered = DES_ON_SCREEN.flatMap(({ label, px }) => (px ? [{ label, px }] : []));
        for (const { label, px } of numbered) {
            expect(away(px), label).toBeGreaterThan(15);
            expect(away(px), label).toBeLessThan(NUMBER);
            for (const other of numbered) if (other !== numbered.find(n => n.label === label)) expect(Math.hypot(px[0] - other.px[0], px[1] - other.px[1]), `${label}, ${other.label}`).toBeGreaterThan(NUMBER);
        }
        expect(DES_CALLOUTS.filter(c => !c.at).map(c => c.label)).toEqual(['What ails you']);
        for (const { label } of DES_CALLOUTS) expect(label.length, label).toBeLessThanOrEqual(40);
    });
});

/* The player's own disc (.env.local.example): the layout file beside the pictures. Sections of a tag, a size and a count, 16 bytes; a dialog is 64
 * bytes and its objects 32, each naming a shape by its place among the shapes. */
const DES_MENU = process.env.DES_MENU;
function readLayout(b: Buffer): (dialog: string) => { name: string; to: Box; from: Box }[] {
    const sections = new Map<string, number>();
    for (let at = 16; at + 16 <= b.length; at += 16 + b.readUInt32BE(at + 4)) sections.set(b.toString('latin1', at, at + 4), at + 16);
    const start = (tag: string): number => sections.get([...tag.padEnd(4, '\0')].reverse().join('')) ?? Number.NaN;
    const text = (offset: number): string => {
        let out = '';
        for (let p = start('STR') + offset; b.readUInt16BE(p) !== 0; p += 2) out += String.fromCharCode(b.readUInt16BE(p));
        return out;
    };
    const box = (at: number): Box => [b.readInt16BE(at), b.readInt16BE(at + 2), b.readInt16BE(at + 4), b.readInt16BE(at + 6)];
    return dialog => {
        for (let d = start('DLG'); d < b.length - 64; d += 64) {
            if (text(b.readUInt32BE(d)) !== dialog) continue;
            const objects = start('DLGO') + b.readUInt32BE(d + 36);
            return Array.from({ length: b.readUInt16BE(d + 34) }, (_, i) => {
                const o = objects + i * 32;
                const shape = start('SHPR') + b.readUInt32BE(start('SHAP') + b.readUInt32BE(o + 4) + 4);
                return { name: text(b.readUInt32BE(o)), to: box(shape), from: box(shape + 8) };
            });
        }
        throw new Error(`no ${dialog}`);
    };
}

describe.runIf(DES_MENU)('DES-65: the places against the disc’s layout file (DES_MENU)', () => {
    it('has every piece that isn’t a bar or a slot’s picture where the game has it', () => {
        const layout = readLayout(fs.readFileSync(path.join(DES_MENU ?? '', 'menu.drb')));
        const main = layout('F20-00');
        const at = (name: string) => main.find(o => o.name === name)?.to.slice(0, 2);
        expect([at('F20-00_magic'), at('F20-00_item'), at('F20-00_arms_l')]).toEqual([[...SLOTS.magic], [...SLOTS.item], [...SLOTS.left]]);
        const known = new Set([...main, ...layout('F20_boss_HP'), ...layout('soul_param')].map(o => JSON.stringify([o.from, o.to])));
        const names = ['piece17', 'icon_eye_normal', 'eye_BG_s', 'icon_eye_normal1'];
        for (const n of names) expect(SCREEN_PIECES.some(p => JSON.stringify([p.from, p.to]) === JSON.stringify([main.find(o => o.name === n)?.from, main.find(o => o.name === n)?.to])), n).toBe(true);
        const found = SCREEN_PIECES.filter(p => known.has(JSON.stringify([p.from, p.to])));
        /* those four, the souls' three, the demon's empty bar and its frame's three */
        expect(found.length).toBeGreaterThanOrEqual(10);
        /* the bars start, and stand, where the game's do */
        for (const bar of ['bar_1_hp', 'bar_1_mp', 'bar_1_sp']) {
            const o = main.find(x => x.name === bar);
            expect(SCREEN_PIECES.some(p => p.from.join() === o?.from.join() && p.to[0] === o.to[0] && p.to[1] === o.to[1] && p.to[3] === o.to[3]), bar).toBe(true);
        }
    });
});
