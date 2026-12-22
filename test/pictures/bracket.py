"""Makes bracket.FCStd, the made-up motor bracket in caca's README pictures.

    python bracket.py bracket.FCStd      (needs cadquery-ocp below version 8)
"""
import sys, tempfile, zipfile, os
from OCP.gp import gp_Pnt, gp_Vec, gp_Dir, gp_Ax2, gp_Circ
from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeEdge as Edge, BRepBuilderAPI_MakeWire as Wire, BRepBuilderAPI_MakeFace as Face
from OCP.BRepPrimAPI import BRepPrimAPI_MakePrism as Prism
from OCP.BRepAlgoAPI import BRepAlgoAPI_Fuse as Fuse, BRepAlgoAPI_Cut as Cut
from OCP.BRepFilletAPI import BRepFilletAPI_MakeFillet as Fillet, BRepFilletAPI_MakeChamfer as Chamfer
from OCP.BRep import BRep_Builder, BRep_Tool
from OCP.BRepAdaptor import BRepAdaptor_Curve
from OCP.GeomAbs import GeomAbs_Circle, GeomAbs_Line
from OCP.TopoDS import TopoDS_Compound, TopoDS
from OCP.TopTools import TopTools_IndexedMapOfShape
from OCP.TopExp import TopExp
from OCP.TopAbs import TopAbs_EDGE
from OCP.BRepTools import BRepTools
from OCP.ShapeUpgrade import ShapeUpgrade_UnifySameDomain as Unify

# Sketch planes: where x, y on the sketch are in space, and which way is out.
flat = lambda z: (lambda x, y: gp_Pnt(x, y, z), gp_Dir(0, 0, 1))
wall = lambda y0: (lambda x, y: gp_Pnt(x, y0, y), gp_Dir(0, -1, 0))

class Sketch:
    def __init__(self, label, plane): self.label, (self.at, self.out), self.wires, self.sizes = label, plane, [], []
    def rect(self, x0, y0, x1, y1):
        p = [self.at(*c) for c in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]; w = Wire()
        for k in range(4): w.Add(Edge(p[k], p[(k + 1) % 4]).Edge())
        self.wires.append(w.Wire()); self.sizes += [(7, x1 - x0), (8, y1 - y0)]; return self
    def circle(self, x, y, r):
        self.wires.append(Wire(Edge(gp_Circ(gp_Ax2(self.at(x, y), self.out), r)).Edge()).Wire()); self.sizes.append((18, 2 * r)); return self
    def solid(self, length):
        out = compound(); v = gp_Vec(self.out).Multiplied(length)
        for w in self.wires: BRep_Builder().Add(out, Prism(Face(w).Face(), v).Shape())
        return out
    def shape(self):
        out = compound()
        for w in self.wires: BRep_Builder().Add(out, w)
        return out
def compound():
    c = TopoDS_Compound(); BRep_Builder().MakeCompound(c); return c
def tidy(shape):
    u = Unify(shape, True, True, True); u.Build(); return u.Shape()
def edges(shape, test):
    found = TopTools_IndexedMapOfShape(); TopExp.MapShapes_s(shape, TopAbs_EDGE, found); out = []
    for k in range(1, found.Extent() + 1):
        e = TopoDS.Edge_s(found.FindKey(k)); c = BRepAdaptor_Curve(e)
        if test(c): out.append((k, e))
    assert out; return out
def straight(c, axis, where):
    if c.GetType() != GeomAbs_Line: return False
    a, b = c.Value(c.FirstParameter()), c.Value(c.LastParameter())
    d = {'x': abs(a.X() - b.X()), 'y': abs(a.Y() - b.Y()), 'z': abs(a.Z() - b.Z())}
    return all(d[k] < 1e-6 for k in d if k != axis) and d[axis] > 1 and where(a)
def text(shape):
    with tempfile.TemporaryDirectory() as folder:
        p = os.path.join(folder, 'a.brp'); assert BRepTools.Write_s(shape, p); return open(p).read()

objects = []   # name, type, label, properties, shown, colour
files = {}
count = {}
def add(kind, label, properties, shape=None, shown=False, colour=None):
    base = kind.split('::')[1].replace('SketchObject', 'Sketch'); n = count.get(base, 0); count[base] = n + 1
    name = base + (f'{n:03d}' if n else '')
    if shape is not None:
        files[f'{name}.Shape.brp'] = text(shape)
        properties = [('Shape', 'Part::PropertyPartShape', f'<Part file="{name}.Shape.brp"/>'), *properties]
    objects.append((name, kind, label, properties, shown, colour)); return name
length = lambda name, value: (name, 'App::PropertyLength', f'<Float value="{value}"/>')
class Body:
    def __init__(self, label, colour): self.label, self.colour, self.now, self.last, self.members = label, colour, None, None, []
    def sketch(self, s):
        rows = ''.join(f'<Constrain Name="" Type="{t}" Value="{v}" IsDriving="1"/>' for t, v in s.sizes)
        self.members.append(add('Sketcher::SketchObject', s.label, [('Constraints', 'Sketcher::PropertyConstraintList', f'<ConstraintList count="{len(s.sizes)}">{rows}</ConstraintList>')], s.shape())); return self.members[-1]
    def extrude(self, kind, label, s, size):
        profile = self.sketch(s); solid = s.solid(size if kind == 'Pad' else -size)
        self.now = solid if self.now is None else tidy((Fuse if kind == 'Pad' else Cut)(self.now, solid).Shape())
        self.done(kind, label, [('Profile', 'App::PropertyLinkSub', f'<LinkSub value="{profile}" count="0"></LinkSub>'), ('Type', 'App::PropertyEnumeration', '<Integer value="0"/>'), length('Length', size)])
    def dress(self, kind, label, test, size):
        found = edges(self.now, test); make = (Fillet if kind == 'Fillet' else Chamfer)(self.now)
        for _, e in found: make.Add(size, e)
        self.now = make.Shape(); subs = ''.join(f'<Sub value="Edge{k}"/>' for k, _ in found)
        self.done(kind, label, [('Base', 'App::PropertyLinkSub', f'<LinkSub value="{self.last}" count="{len(found)}">{subs}</LinkSub>'), length('Radius' if kind == 'Fillet' else 'Size', size)])
    def done(self, kind, label, properties):
        if self.last: properties.append(('BaseFeature', 'App::PropertyLink', f'<Link value="{self.last}"/>'))
        self.last = add('PartDesign::' + kind, label, properties, self.now); self.members.append(self.last)
    def finish(self):
        group = ''.join(f'<Link value="{m}"/>' for m in self.members)
        add('PartDesign::Body', self.label, [('Group', 'App::PropertyLinkList', f'<LinkList count="{len(self.members)}">{group}</LinkList>'), ('Tip', 'App::PropertyLink', f'<Link value="{self.last}"/>')], self.now, True, self.colour)

b = Body('Bracket', (0.36, 0.55, 0.62))
b.extrude('Pad', 'Base', Sketch('Base outline', flat(0)).rect(-40, -34, 40, 25), 8)
b.extrude('Pad', 'Upright', Sketch('Upright outline', wall(25)).rect(-28, 0, 28, 62), 9)
b.extrude('Pad', 'Boss', Sketch('Boss outline', wall(16)).circle(0, 38, 17), 5)
b.extrude('Pocket', 'Bore', Sketch('Bore outline', wall(11)).circle(0, 38, 11), 20)
holes = Sketch('Hole centres', flat(8))
for x in (-31, 31):
    for y in (-25, 2): holes.circle(x, y, 3.3)
b.extrude('Pocket', 'Mounting holes', holes, 10)
b.dress('Fillet', 'Base corners', lambda c: straight(c, 'z', lambda p: abs(p.Y() + 34) < 1e-6), 9)
b.dress('Fillet', 'Upright corners', lambda c: straight(c, 'y', lambda p: abs(p.Z() - 62) < 1e-6), 16)
b.dress('Fillet', 'Inside corner', lambda c: straight(c, 'x', lambda p: abs(p.Z() - 8) < 1e-6 and abs(p.Y() - 16) < 1e-6), 5)
b.dress('Chamfer', 'Bore chamfer', lambda c: c.GetType() == GeomAbs_Circle and abs(c.Circle().Radius() - 11) < 1e-6 and abs(c.Circle().Location().Y() - 11) < 1e-6, 1.5)
b.finish()
m = Body('Motor', (0.78, 0.45, 0.24))
m.extrude('Pad', 'Can', Sketch('Can outline', wall(61)).circle(0, 38, 16), 36)
m.extrude('Pad', 'Nose', Sketch('Nose outline', wall(25)).circle(0, 38, 10.8), 12)
m.extrude('Pad', 'Shaft', Sketch('Shaft outline', wall(13)).circle(0, 38, 3), 28)
m.dress('Fillet', 'Can edge', lambda c: c.GetType() == GeomAbs_Circle and abs(c.Circle().Radius() - 16) < 1e-6 and abs(c.Circle().Location().Y() - 61) < 1e-6, 3)
m.finish()

prop = lambda n, t, v: f'<Property name="{n}" type="{t}">{v}</Property>'
def table(rows): return f'<Properties Count="{len(rows)}">{"".join(prop(*r) for r in rows)}</Properties>'
rgba = lambda c: (round(c[0] * 255) << 24) | (round(c[1] * 255) << 16) | (round(c[2] * 255) << 8)
document = '<?xml version="1.0" encoding="utf-8"?>\n<Document SchemaVersion="4" ProgramVersion="0.21" FileVersion="1">' + table([('Label', 'App::PropertyString', '<String value="Motor bracket"/>')]) \
    + f'<Objects Count="{len(objects)}">' + ''.join(f'<Object type="{t}" name="{n}" id="{k + 1}"/>' for k, (n, t, *_) in enumerate(objects)) + '</Objects>' \
    + f'<ObjectData Count="{len(objects)}">' + ''.join(f'<Object name="{n}">' + table([('Label', 'App::PropertyString', f'<String value="{l}"/>'), *p]) + '</Object>' for n, t, l, p, *_ in objects) + '</ObjectData></Document>'
gui = '<?xml version="1.0" encoding="utf-8"?>\n<Document SchemaVersion="1"><ViewProviderData Count="%d">' % len(objects) + ''.join(
    f'<ViewProvider name="{n}">' + table([('Visibility', 'App::PropertyBool', f'<Bool value="{str(s).lower()}"/>')] + ([('ShapeColor', 'App::PropertyColor', f'<PropertyColor value="{rgba(c)}"/>')] if c else [])) + '</ViewProvider>'
    for n, t, l, p, s, c in objects) + '</ViewProviderData></Document>'
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED) as z:
    for name, data in {'Document.xml': document, 'GuiDocument.xml': gui, **files}.items(): z.writestr(zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)), data, zipfile.ZIP_DEFLATED)
print(len(objects), 'objects', os.path.getsize(sys.argv[1]), 'bytes')
