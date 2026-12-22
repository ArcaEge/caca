// Shows a text file as more than plain text: Markdown laid out, and code in
// colours. The libraries for it are fetched when the first such file is opened.

// The endings of code, and what highlight.js calls each. OpenSCAD isn't one of
// its languages, but reads enough like C.
const LANGUAGES = {
    c: 'c', h: 'cpp', cpp: 'cpp', cc: 'cpp', hpp: 'cpp', ino: 'arduino', cs: 'csharp', java: 'java', js: 'javascript', mjs: 'javascript', jsx: 'javascript',
    ts: 'typescript', tsx: 'typescript', py: 'python', rs: 'rust', go: 'go', lua: 'lua', sh: 'bash', sql: 'sql', scad: 'c', json: 'json', yaml: 'yaml', yml: 'yaml',
    toml: 'ini', ini: 'ini', cfg: 'ini', xml: 'xml', html: 'xml', css: 'css',
};
// Colouring goes through the text many times, so a very long file stays plain.
const LONGEST = 200_000;

const endingOf = (name) => name.split('.').pop().toLowerCase();

// The element to show `text` in, or null for text that is only text. `entries`
// are the files that came with it, for the pictures in Markdown.
export async function renderText(entry, text, entries) {
    const ending = endingOf(entry.name);
    if (text.length > LONGEST) return null;
    if (ending === 'md' || ending === 'markdown') return (await import('./markdown.js')).markdown(text, entry, entries);
    const language = LANGUAGES[ending];
    if (!language) return null;
    const { colour } = await import('./highlight.js');
    const code = document.createElement('code');
    code.textContent = text;
    colour(code, language);
    const block = document.createElement('pre');
    block.className = 'cad-file-text code';
    block.append(code);
    return block;
}
