import { listZip, unzipEntry } from '@arcaege/unc/kit';

// A Krita file (.kra, or .krz, its archive kind) is a zip of its layers, and
// Krita saves the whole picture beside them: at full size in mergedimage.png,
// and no more than 256 pixels wide or high in preview.png. A .krz, a file from
// an old Krita and some templates have only the small one.

/** { picture, small }: the picture in a Krita file's bytes, and whether it is only the small one. */
export async function kritaPicture(bytes) {
    const files = listZip(bytes);
    const whole = files.get('mergedimage.png');
    const entry = whole || files.get('preview.png');
    if (!entry) throw new Error('Krita saved no picture in it');
    return { picture: new Blob([await unzipEntry(entry)], { type: 'image/png' }), small: !whole };
}
