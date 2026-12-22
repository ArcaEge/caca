// What the viewer says about each kind of file, by the program it comes from:
//
//   name         the program
//   properties   whether bodies have a Properties panel (volume, area, mass)
//   pane, up, timeline   the parts list's heading, the up button's tooltip and
//                the history bar's name
//   hiddenNote(label)    why a body the file names isn't drawn
//   noTimeline   in place of the history, when there is none
//   history(count)       the history in the summary line
//   featureNote(step)    under a step's settings
//   bodiesLabel, bodyWords, componentWord, noSketches, rollbackNote: optional

const features = (count) => (count ? `${count} feature${count === 1 ? '' : 's'}` : 'no features');

export const FUSION = {
    name: 'Fusion',
    properties: true,
    pane: 'Browser',
    up: "Which axis points up (read from the design, Z up if it doesn't say)",
    timeline: 'Timeline',
    // Fusion only saves display meshes for what was shown when the file was
    // saved.
    hiddenNote: (label) => `${label} was hidden when saved.`,
    noTimeline: 'No timeline: this design has no history.',
    history: (count) => (count ? `${count} timeline steps` : 'no timeline'),
    featureNote: () => 'Read-only, as saved.',
};

export const FREECAD = {
    name: 'FreeCAD',
    properties: true,
    pane: 'Model',
    up: 'Which axis points up (FreeCAD designs are Z up)',
    timeline: 'Features',
    // FreeCAD saves every shape exactly, so all of it can be drawn; only a
    // body left out to save time, or saved in binary, has no preview.
    hiddenNote: (label) => `${label}: hidden when saved, or too large to preview.`,
    noTimeline: 'No features: no history saved.',
    history: features,
    featureNote: () => 'Read-only, as saved in the file.',
};

// What each feature's dialog holds is in SolidWorks' own closed records, so
// its history shows names and dimensions only.
export const SOLIDWORKS = {
    name: 'SolidWorks',
    properties: true,
    pane: 'Model',
    up: 'Which axis points up (Z up to start; SolidWorks itself shows designs Y up)',
    timeline: 'Features',
    hiddenNote: (label) => `${label}: not in the file's display data.`,
    noTimeline: 'No features: none saved in this file.',
    history: features,
    featureNote: () => 'Names and dimensions, as saved.',
};

// Files with no history or sketches of their own.
const plain = (name, noTimeline, more = {}) => ({
    name,
    // Volume, area and size from the mesh (no material, so no mass).
    properties: true,
    pane: 'Browser',
    up: 'Which axis points up (Z unless you switch it)',
    timeline: 'History',
    // A STEP assembly's top holds nothing of its own, so it isn't counted.
    componentWord: 'components',
    hiddenNote: (label) => `${label} isn't in the file's display data.`,
    noTimeline,
    history: () => 'no history',
    featureNote: () => 'Read-only, as saved in the file.',
    ...more,
});
const exchange = (file) => plain('a CAD program', `No history: ${file} file keeps only the shapes.`);
const STEP = exchange('a STEP');
const IGES = exchange('an IGES');
const BREP = exchange('a BREP');

const photo = (mime) => ({ label: 'Image', picture: mime });
const text = (label = 'Text') => ({ label, text: true });

// How each kind of file is previewed, by its ending: `app` for a design,
// `text`, or `picture` (a photo's type, or 'saved' for the picture inside a
// SolidWorks drawing). A design's label is unc's.
export const KINDS = {
    '.f3d': { app: FUSION },
    '.f3z': { app: FUSION },
    '.fcstd': { app: FREECAD },
    '.sldprt': { app: SOLIDWORKS },
    '.sldasm': { app: SOLIDWORKS },
    '.slddrw': { picture: 'saved' },
    '.step': { app: STEP },
    '.stp': { app: STEP },
    '.igs': { app: IGES },
    '.iges': { app: IGES },
    '.brep': { app: BREP },
    '.brp': { app: BREP },
    '.stl': { app: plain('a slicer or CAD program', 'No history: an STL file is just a mesh.') },
    '.3mf': { app: plain('a slicer or CAD program', 'No history: a 3MF file is just meshes to print.', { componentWord: 'plates' }) },
    '.obj': { app: plain('a CAD program', 'No history: an OBJ file is just a mesh.') },
    '.ply': { app: plain('a scanner or CAD program', 'No history: a PLY file is just a mesh.') },
    '.glb': { app: plain('a 3D program', 'No history: a glTF file is just meshes.', { up: 'Which axis points up (Y, as glTF files are made)' }) },
    '.dxf': { app: plain('a CAD program', 'No history: a DXF file is a flat drawing.', { noSketches: true }) },
    '.gcode': { app: plain('a slicer', 'No history: G-code is the printer\'s instructions.', { noSketches: true }) },
    '.txt': text(),
    // A project's notes and its code-made CAD (OpenSCAD, CadQuery) as text.
    '.md': text('Markdown'),
    '.markdown': text('Markdown'),
    '.scad': text('OpenSCAD'),
    '.py': text('Python'),
    '.csv': text(),
    '.json': text('JSON'),
    // Its firmware and scripts.
    '.ino': text('Arduino'),
    '.c': text('C'),
    '.h': text('C header'),
    '.cc': text('C++'),
    '.cpp': text('C++'),
    '.hpp': text('C++ header'),
    '.cs': text('C#'),
    '.java': text('Java'),
    '.js': text('JavaScript'),
    '.mjs': text('JavaScript'),
    '.jsx': text('JavaScript'),
    '.ts': text('TypeScript'),
    '.tsx': text('TypeScript'),
    '.rs': text('Rust'),
    '.go': text('Go'),
    '.lua': text('Lua'),
    '.sh': text('Shell'),
    '.sql': text('SQL'),
    '.yaml': text('YAML'),
    '.yml': text('YAML'),
    '.toml': text('TOML'),
    '.ini': text('INI'),
    '.cfg': text('Settings'),
    '.xml': text('XML'),
    '.html': text('HTML'),
    '.css': text('CSS'),
    '.png': photo('image/png'),
    '.jpg': photo('image/jpeg'),
    '.jpeg': photo('image/jpeg'),
    '.gif': photo('image/gif'),
    '.webp': photo('image/webp'),
    // A laser-cut or drawing's SVG, shown as a picture (an <img> runs none
    // of its scripts).
    '.svg': { label: 'SVG', picture: 'image/svg+xml' },
};

const ending = (name) => (String(name).match(/\.[^./]+$/)?.[0] || '').toLowerCase();

/** How a file of this name is previewed, or null when it can't be. */
export const kindOf = (name) => KINDS[ending(name)] || null;
