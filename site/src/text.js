// Shows a text file as more than plain text: Markdown laid out, a CSV as a table
// and code in colours. What does it is fetched when the first such file is opened.

// The endings of code, and what highlight.js calls each. OpenSCAD isn't one of
// its languages, but reads enough like C.
const LANGUAGES = {
    c: 'c', h: 'cpp', cpp: 'cpp', cc: 'cpp', hpp: 'cpp', ino: 'arduino', cs: 'csharp', java: 'java', js: 'javascript', mjs: 'javascript', jsx: 'javascript',
    ts: 'typescript', tsx: 'typescript', py: 'python', rs: 'rust', go: 'go', lua: 'lua', sh: 'bash', sql: 'sql', scad: 'c', json: 'json', yaml: 'yaml', yml: 'yaml',
    toml: 'ini', ini: 'ini', cfg: 'ini', xml: 'xml', html: 'xml', css: 'css',
};
// Colouring goes through the text many times, so a very long file goes without.
const LONGEST = 200_000;

const endingOf = (name) => name.split('.').pop().toLowerCase();

// The element to show `text` in, with a line about it for a table, or null for
// text that is only text. `entries`
// are the files that came with it, for the pictures in Markdown.
export async function renderText(entry, text, entries) {
    const ending = endingOf(entry.name);
    if (ending === 'md' || ending === 'markdown') return text.length > LONGEST ? null : (await import('./markdown.js')).markdown(text, entry, entries);
    if (ending === 'csv' || ending === 'tsv') return (await import('./table.js')).table(text, entry.name, ending === 'tsv' ? '\t' : null);
    const language = LANGUAGES[ending];
    if (!language) return null;
    const code = document.createElement('code');
    code.textContent = text;
    if (text.length <= LONGEST) (await import('./highlight.js')).colour(code, language);
    // The numbers are one column of text beside the code, which doesn't wrap.
    const numbers = document.createElement('span');
    numbers.className = 'code-lines';
    numbers.setAttribute('aria-hidden', 'true');
    numbers.textContent = text.replace(/\n$/, '').split('\n').map((line, k) => k + 1).join('\n');
    const sheet = document.createElement('div');
    sheet.className = 'code-sheet';
    sheet.append(numbers, code);
    const block = document.createElement('pre');
    block.className = 'cad-file-text code';
    block.append(sheet);
    return block;
}
