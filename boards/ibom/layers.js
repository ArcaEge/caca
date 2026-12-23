// A KiCad layer name's kind and side, for formats that map their own layers onto KiCad's.
export function kicadLayer(name, label) {
    const layer = (kind, side) => (label && label !== name ? { name, kind, side, label } : { name, kind, side });
    if (/^In\d+\.Cu$/.test(name)) return layer('copper', 'inner');
    const sided = /^([FB])\.(\w+)$/.exec(name);
    if (sided) {
        const side = sided[1] === 'F' ? 'top' : 'bottom';
        const kinds = {
            Cu: 'copper',
            Mask: 'mask',
            Paste: 'paste',
            SilkS: 'silk',
            Adhes: 'adhesive',
            Fab: 'fab',
            CrtYd: 'courtyard',
        };
        return layer(kinds[sided[2]] ?? 'user', side);
    }
    if (name === 'Edge.Cuts') return layer('edge', 'none');
    if (name === 'Margin') return layer('margin', 'none');
    return layer('user', 'none');
}

// Layers are created as items first land on them, so a board lists only the layers it uses.
export class LayerTable {
    layers = [];
    #index = new Map();
    #labels = new Map();

    // A key other than the name keeps a second layer of the same KiCad kind apart, such as one format layer that can be
    // shown and hidden on its own.
    get(name, label, key = name) {
        let index = this.#index.get(key);
        if (index === undefined) {
            index = this.layers.length;
            this.layers.push(kicadLayer(name));
            this.#index.set(key, index);
        }
        if (label && label !== name) {
            let labels = this.#labels.get(key);
            if (!labels) this.#labels.set(key, (labels = new Set()));
            if (!labels.has(label)) {
                labels.add(label);
                this.layers[index].label = [...labels].join(', ');
            }
        }
        return index;
    }

    has(name) {
        return this.#index.has(name);
    }
}
