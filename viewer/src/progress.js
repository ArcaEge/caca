const megabytes = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;

// What to say while a file is opening, from unc's progress events. `asking`
// is for a plugin that reads from a server rather than a file.
export function progressText(event) {
    switch (event.stage) {
        case 'downloading': return `Downloading ${megabytes(event.received)}${event.total ? ` of ${megabytes(event.total)}` : ''}…`;
        case 'unpacking': return event.what === 'parts' ? 'Unpacking the parts…' : 'Unpacking…';
        case 'asking': return `${event.slow ? 'Still reading' : 'Reading'} ${event.name}…`;
        case 'placing': return event.name ? `Placing ${event.name}…` : `Placing parts (${event.done} of ${event.total})…`;
        case 'meshing': return `Meshing ${event.name} (${event.done} of ${event.total})…`;
        default: return event.what === 'assembly' ? 'Reading the assembly…' : 'Reading the design…';
    }
}

// A part of a whole from 0 to 1, or null for what isn't one.
const fraction = (value) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : null);

// How far a step says it is itself. (One thing out of one is still under way,
// so it says nothing.)
function ownShare({ received, done, total }) {
    if (received !== undefined) return fraction(received / total);
    return total > 1 ? fraction(done / total) : null;
}

// In whole percent, and 100 only when it is all there. (The little extra makes
// up for 0.57 * 100 coming to just under 57.)
export const percentOf = (share) => Math.floor(share * 100 + 1e-9);

// Follows one opening: gives a function that takes each progress event and
// says { share, text, fresh }: how far the bar is, null for not known, what to
// say, and whether a new step has begun.
//
// An event's own `share` is how far the whole opening is, and once there is one
// only that counts, so the bar never goes back. Without it (an older unc, or a
// plugin) the bar shows how far the step is, and starts again with the next.
export function followProgress() {
    let whole = null;
    let step = null;
    let part = null;
    return (event) => {
        // A second download is a step of its own: a small file can say where
        // the real one is.
        const now = [event.stage, event.what, event.stage === 'downloading' ? event.total : ''].join();
        const fresh = now !== step;
        if (fresh) part = null;
        step = now;
        const share = fraction(event.share);
        if (share !== null) whole = Math.max(whole ?? 0, share);
        const own = ownShare(event);
        if (own !== null) part = Math.max(part ?? 0, own);
        const words = progressText(event);
        // Beside "3 of 20" a percentage would be one number too many.
        const counted = event.received !== undefined || event.done !== undefined;
        // A share still at 0 says nothing yet, and a download may.
        return {
            share: whole || (part ?? whole),
            text: whole === null || counted ? words : `${words} ${percentOf(whole)}%`,
            fresh,
        };
    };
}
