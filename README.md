# caca

> [!WARNING]
> this is entirely vibecoded, do with that what you will. no promises on quality, I just needed a quick tool

Cool Awesome CAD Audit tool: drop in a CAD file and look inside it, in your browser.

It opens Fusion, FreeCAD, SolidWorks, STEP, IGES, BREP, STL, 3MF, OBJ, PLY, glTF, DXF and G-code files, on their own, in a folder or in a zip, or from a link. You get the parts, the timeline (and the design at any step of it), measuring, sections, overhangs and an exploded view. Files from your computer stay on it.

[unc](https://github.com/ArcaEge/unc) reads the files. This draws them.

## Run it

```sh
docker run -p 8080:8080 ghcr.io/arcaege/caca
```

Then open http://localhost:8080. [docs/hosting.md](docs/hosting.md) has the settings, and how to host it as plain static files.

## Use the viewer in your own page

```sh
npm install @arcaege/caca @arcaege/unc three
```

```js
import { createUnc } from '@arcaege/unc';
import { kindOf, mount } from '@arcaege/caca';
import '@arcaege/caca/viewer.css';

const unc = createUnc();
mount(document.querySelector('#viewer'), {
    app: kindOf('bracket.step').app,
    open: (options) => unc.open('/files/bracket.step', options),
});
```

See [docs/using-the-viewer.md](docs/using-the-viewer.md) and [docs/theming.md](docs/theming.md).

## Work on it

```sh
npm install
npm run dev
```

[AGENTS.md](AGENTS.md) says where things are, and [docs/how-it-fits-together.md](docs/how-it-fits-together.md) why.

GPL-3.0.
