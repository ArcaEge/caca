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
