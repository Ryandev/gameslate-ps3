# Third-party notices

Parts of this repository may be derived from other projects' source code. Their licences require
the notices below to go with that code, including in the built plugin: the build copies this file
into it.

Code ported from an MIT, BSD or CC0 project gets a section here (the project, its URL, each
derived file by its path and what it follows, then the licence text in a fenced block), and each
derived file starts with `/*! Derived from <repo> (<licence>, <copyright>) */`.
`plugin/notices.test.ts` fails on a file with that header that isn't named here. GPL code, or code
with no licence, is never ported (`.claude/rules/data-licensing.md`).

No code is derived from another project yet. Soulbrandt (MIT, its own code only) is followed for
facts (addresses, object layouts, the tendency bands), which need no notice. SoulsFormats (GPL-3.0) and
soulstruct (GPL-3.0-or-later, by its pyproject.toml) are followed for file-layout facts only (`files.ts`, `collision.ts`, `flver.ts`, `pieces.ts`, `textures.ts` and `level-textures.ts` in
`plugin/demons-souls/tools/`, our own readers): no code of theirs is here.

## DemonSave-PS3

https://github.com/jij3x/DemonSave-PS3 — followed for facts (a save layout: the addresses, and
`tools/ps3-headless/ds-save-fields.mjs`), and the source of
`plugin/demons-souls/items.ts`: the ring and key-item ids and their names, from its
`data/rings.json` and `data/goods.json`; and of `plugin/demons-souls/gear.ts`: the weapon,
ammunition, armour, consumable and upgrade-material ids and their names, from its
`data/weapons.json`, `data/armors.json` and `data/goods.json`.

```
MIT License

Copyright (c) 2026 jij3x

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
