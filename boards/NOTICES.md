# What the board viewer borrows

caca reads and draws KiCad files, Gerber files and interactive BOMs with code from FART, by Hack Club
(https://github.com/hackclub/fart, at commit bcc34bc), under the MIT licence
below. It is changed: turned into plain JavaScript, cut down to what these files
need, and drawn in caca's own page and colours. In this repo it is `boards/`, and
in `viewer/src/boards/`: `board3d.js`, `compile.js`, `connect.js`, `geom.js`,
`layers.js`, `model.js`, `outline.js`, `pick.js`, `render.js`, `sets.js`,
`sheetNets.js`, `space.js`, and parts of `files.js` and `solid.js`.

FART's reader is itself built on:

- KiCanvas, by Alethea Katherine Flowers (MIT), in `boards/kicanvas/` with
  FART's changes. Its notice, and those of what it bundles, is
  `boards/kicanvas/LICENSE.md`
- tracespace, by Mike Cousins (MIT), which reads Gerber and drill files
- clipper2-ts (BSL-1.0), which cuts shapes out of others

## FART

MIT License

Copyright (c) 2026 Hack Club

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
