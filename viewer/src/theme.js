// The colours in the 3D view. The ones that depend on the page come from the
// CSS variables named here, set on the viewer or anything around it; the
// panels' own colours are in viewer.css.

export const BODY = 0xa0a0a0;
export const EDGE = 0x1b1f24;
export const PLANE = 0xf2a93b;
export const BETWEEN = 0xff3d7f;
// The inside of a body cut by a section.
export const CAP = 0xd9534f;
// The axes, shared by the grid, the origin and the view cube.
export const AXIS_X = 0xe0383e;
export const AXIS_Y = 0x2ea043;
export const AXIS_Z = 0x2f6fe0;

const FROM_PAGE = {
    // Edges with no faces behind them (wireframe).
    wire: ['--cad-3d-wire', '#dce9f7'],
    sketch: ['--cad-3d-sketch', '#2a7fd4'],
    // The sketch a picked step is about.
    picked: ['--cad-3d-picked', '#ff8a00'],
    measured: ['--cad-3d-measured', '#18b4ff'],
    accent: ['--cad-3d-hover', '#4aa3e8'],
    grid: ['--cad-3d-grid', '#34485d'],
    gridMajor: ['--cad-3d-grid-major', '#46607a'],
    cube: ['--cad-3d-cube', '#d9dee4'],
    cubeRim: ['--cad-3d-cube-rim', '#b9c1ca'],
    cubeEdge: ['--cad-3d-cube-edge', '#7d8792'],
    cubeText: ['--cad-3d-cube-text', '#3b4148'],
};

export function palette(element) {
    const style = getComputedStyle(element);
    return Object.fromEntries(Object.entries(FROM_PAGE).map(([name, [variable, otherwise]]) => [name, style.getPropertyValue(variable).trim() || otherwise]));
}
