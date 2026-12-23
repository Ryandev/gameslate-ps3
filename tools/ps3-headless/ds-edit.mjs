// ds-edit.mjs <save folder> <out folder> <field>=<value>... : a copy of a decrypted Demon's Souls save with
// fields of its character changed, in USER.DAT and 1USER.DAT (the two files that hold the character), printing
// each byte range changed and the file's sha1 before and after: what a run on an edited save has to name
// (.claude/rules/memory-offsets.md, PS3). The edited saves stay on the PC or in the scratchpad.
// Fields: ds-save-fields.mjs, from jij3x/DemonSave-PS3's savefile/layout.rs (MIT).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { FIELDS, positionAt } from './ds-save-fields.mjs';

const [src, out, ...edits] = process.argv.slice(2);
if (edits.length === 0) throw new Error('usage: ds-edit.mjs <save folder> <out folder> <field>=<value>...');
const sha1 = b => createHash('sha1').update(b).digest('hex');
/* the character's name (UTF-16) starts here; an empty one is an unused file */
const NAME_AT = 0xd5;

const wanted = edits.map(e => {
    const cut = e.indexOf('=');
    const [name, value] = [e.slice(0, cut), Number(e.slice(cut + 1))];
    /* @0x420=1005: a word at a raw offset, for a record the fields don't name (an inventory slot's item id) */
    const field = name.startsWith('@') ? { type: 's32', at: [Number(name.slice(1))] } : FIELDS[name];
    if (!field) throw new Error(`no field ${name}: ${Object.keys(FIELDS).join(', ')}`);
    if (cut < 1 || e.slice(cut + 1).trim() === '' || !Number.isFinite(value)) throw new Error(`${e}: not a number`);
    return { name, value, field };
});

fs.cpSync(src, out, { recursive: true, errorOnExist: true, force: false });
let edited = 0;
for (const file of ['USER.DAT', '1USER.DAT']) {
    const at = path.join(out, file);
    const b = fs.readFileSync(at);
    if (b.readUInt16LE(NAME_AT) === 0) continue;
    const before = sha1(b);
    for (const { name, value, field } of wanted) {
        const offsets = field.position === undefined ? field.at : [positionAt(b) + field.position];
        for (const o of offsets) {
            if (field.type === 'f32') b.writeFloatBE(value, o);
            else if (field.type === 'u8') b.writeUInt8(value, o);
            else b.writeInt32BE(value, o);
            console.log(`${file}: ${name} at 0x${o.toString(16)} = ${value}`);
        }
    }
    fs.writeFileSync(at, b);
    edited++;
    console.log(`${file}: ${before} -> ${sha1(b)}`);
}
/* both files unused: the copy would load as it was, and the run look edited */
if (edited === 0) throw new Error(`${src}: no file holds a character`);
