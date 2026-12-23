import { listZip, unzipEntry } from '@arcaege/unc/kit';

// Files someone picked or dropped, as a unc plugin: they become a collection
// like an archive's, so an assembly finds its parts among them, and the one
// they are for is suggested. unc.open({ kind: 'files', files }), where each is
// { path, size, bytes() }, and blob() for one on the computer. A zip among them opens like a folder. `remote` files
// have still to be downloaded, so of theirs only small zips do, and `size` can
// be null.

const CLUTTER = /(^|\/)(__MACOSX\/|\.DS_Store$|\._[^/]*$|Thumbs\.db$|desktop\.ini$|\.git\/)/i;
// Together, how much of the zips to unpack in the page.
const ZIP_LIMIT = 256 * 1048576;
const REMOTE_ZIP_LIMIT = 10 * 1048576;

export const filesPlugin = {
    id: 'files',
    async open({ source }) {
        const entries = [];
        let budget = source.files.some((file) => file.remote) ? REMOTE_ZIP_LIMIT : ZIP_LIMIT;
        for (const file of source.files) {
            if (CLUTTER.test(file.path)) continue;
            if (/\.zip$/i.test(file.path) && file.size !== null && file.size <= budget) {
                budget -= file.size;
                try {
                    for (const [path, entry] of listZip(await file.bytes())) {
                        if (CLUTTER.test(path)) continue;
                        entries.push({ path: `${file.path}/${path}`, size: entry.size, encrypted: Boolean(entry.encrypted), bytes: () => unzipEntry(entry) });
                    }
                    continue;
                } catch { /* listed as the file it is */ }
            }
            entries.push({ path: file.path, size: file.size, encrypted: false, bytes: file.bytes, ...(file.blob && { blob: file.blob }) });
        }
        return { kind: 'collection', entries };
    },
};

const local = (file, path = file.webkitRelativePath || file.name) => ({ path, size: file.size, blob: async () => file, bytes: async () => new Uint8Array(await file.arrayBuffer()) });
export const fromPicker = (list) => [...list].map((file) => local(file));

// Everything in a drop, folders included. Has to start inside the drop event,
// since the browser empties it afterwards.
export async function fromDrop(transfer) {
    const roots = [...transfer.items].filter((item) => item.kind === 'file').map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
    if (!roots.length) return fromPicker(transfer.files);
    const found = [];
    const walk = async (entry) => {
        if (found.length >= 5000) return;
        if (entry.isFile) {
            const file = await new Promise((resolve, reject) => { entry.file(resolve, reject); });
            found.push(local(file, entry.fullPath.replace(/^\//, '')));
            return;
        }
        const reader = entry.createReader();
        // A folder's contents come some at a time, until there are none.
        for (;;) {
            const some = await new Promise((resolve, reject) => { reader.readEntries(resolve, reject); });
            if (!some.length) return;
            for (const one of some) await walk(one);
        }
    };
    for (const root of roots) await walk(root);
    return found;
}
