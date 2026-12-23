import { el } from './dom.js';

// Sound and video, in the browser's own player. What plays depends on the
// browser: the same .mp4 can hold a kind of video one of them knows and
// another doesn't.

// Kinds of video and sound that aren't in every browser, by the letters a file
// says them with.
const CODECS = { hvc1: 'HEVC', hev1: 'HEVC', dvh1: 'HEVC', av01: 'AV1', ap4h: 'ProRes', apch: 'ProRes', apcn: 'ProRes', apcs: 'ProRes', mp4v: 'MPEG-4 Part 2', alac: 'Apple Lossless', theora: 'Theora' };
// They are in the file's index, mostly, which is at its start or its end.
const INDEX = 2 * 1048576;

async function codecOf(blob) {
    const ends = [blob.slice(0, INDEX), blob.slice(Math.max(INDEX, blob.size - INDEX))];
    const text = (await Promise.all(ends.map(async (end) => new TextDecoder('latin1').decode(await end.arrayBuffer())))).join('');
    return CODECS[Object.keys(CODECS).find((letters) => text.includes(letters))] || null;
}

/** 75.4 as "1:15", and an hour or more as "1:02:05". */
export function timeText(seconds) {
    const all = Math.round(seconds);
    const pad = (n) => String(n).padStart(2, '0');
    const [hours, minutes] = [Math.floor(all / 3600), Math.floor(all / 60) % 60];
    return `${hours ? `${hours}:${pad(minutes)}` : minutes}:${pad(all % 60)}`;
}

// A player for `blob` in `host`. `kind` is the file's, from programs.js. `say`
// takes the line about it. Returns destroy().
export function player(host, blob, { kind, name, say }) {
    const film = kind.media.startsWith('video/');
    const url = URL.createObjectURL(blob.slice(0, blob.size, kind.media));
    const media = el(film ? 'video' : 'audio');
    let gone = false;
    media.controls = true;
    media.preload = 'metadata';
    media.setAttribute('aria-label', name);
    // A phone would otherwise play it over the whole screen.
    media.playsInline = true;
    media.addEventListener('loadedmetadata', async () => {
        const about = [media.videoWidth && `${media.videoWidth} × ${media.videoHeight}`, Number.isFinite(media.duration) && timeText(media.duration)].filter(Boolean).join(' · ');
        say(about);
        // With a video it doesn't know, a browser still plays the sound.
        if (!film || media.videoWidth) return;
        host.classList.add('is-sound');
        const codec = await codecOf(blob).catch(() => null);
        if (codec && !gone) say([about, `this browser can't show ${codec} video, so only its sound plays`].filter(Boolean).join(' · '));
    });
    media.addEventListener('error', async () => {
        const codec = await codecOf(blob).catch(() => null);
        if (gone) return;
        say('');
        media.replaceWith(el('p', 'cad-files-status', `This browser can't play ${codec ? `${codec} ${film ? 'video' : 'sound'}` : 'this file'}. Try another browser, or convert it to ${film ? 'MP4 (H.264)' : 'MP3'}.`));
    }, { once: true });
    media.src = url;
    host.append(media);
    return () => {
        gone = true;
        media.pause();
        // Taken away, so that the browser stops reading it.
        media.removeAttribute('src');
        media.load();
        URL.revokeObjectURL(url);
    };
}
