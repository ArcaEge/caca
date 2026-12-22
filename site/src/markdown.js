import createPurifier from 'dompurify';
import { Marked } from 'marked';
import { callouts } from './callouts.js';
import { colour } from './highlight.js';

// Markdown, laid out. The file may be anyone's, and Markdown can hold any HTML,
// so what comes out is cut down to plain formatting: nothing that runs, looks
// like part of caca, or tells another site that the file was opened.
const marked = new Marked({ gfm: true });
const purifier = createPurifier(window);
const LANGUAGE = /^language-[\w+#.-]+$/;
purifier.addHook('uponSanitizeAttribute', (node, data) => {
    // The one class kept says what language a block of code is in.
    if (data.attrName === 'class') data.keepAttr = node.nodeName === 'CODE' && LANGUAGE.test(data.attrValue);
});
purifier.addHook('uponSanitizeElement', (node, data) => {
    // The boxes of a task list are the only ones there can be.
    if (data.tagName === 'input' && (node.getAttribute('type') !== 'checkbox' || !node.hasAttribute('disabled'))) node.remove();
});
purifier.addHook('afterSanitizeAttributes', (node) => {
    // A picture is fetched as soon as it is part of the page, even before it
    // shows, so its address is put aside while it still isn't.
    if (node.nodeName !== 'IMG') return;
    node.setAttribute('data-from', node.getAttribute('src') || '');
    node.removeAttribute('src');
});
const RULES = {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'button', 'select', 'textarea', 'video', 'audio', 'source', 'track', 'map', 'area', 'dialog'],
    FORBID_ATTR: ['style', 'id', 'name', 'srcset', 'background', 'popover', 'popovertarget', 'tabindex', 'accesskey', 'autofocus'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
};

const PICTURES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' };
// GitHub's way of naming a heading, for links within the file.
const slug = (text) => text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-');

// Where `to`, written in the file at `from`, leads among the files with it.
function pathOf(from, to) {
    const parts = to.startsWith('/') ? [] : from.split('/').slice(0, -1);
    let plain = to.split(/[?#]/)[0];
    try { plain = decodeURIComponent(plain); } catch { /* as it is written */ }
    for (const part of plain.split('/')) {
        if (part === '..') parts.pop();
        else if (part && part !== '.') parts.push(part);
    }
    return parts.join('/');
}

const dataAddress = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
});

export function markdown(text, entry, entries = []) {
    const page = document.createElement('article');
    page.className = 'cad-file-text markdown';
    page.append(purifier.sanitize(marked.parse(text), RULES));
    callouts(page);

    for (const code of page.querySelectorAll('pre > code')) {
        const language = [...code.classList].find((name) => LANGUAGE.test(name))?.slice('language-'.length).toLowerCase();
        code.removeAttribute('class');
        if (language) colour(code, language);
    }
    for (const table of page.querySelectorAll('table')) {
        const box = document.createElement('div');
        box.className = 'markdown-table';
        table.replaceWith(box);
        box.append(table);
    }
    const headings = [...page.querySelectorAll('h1, h2, h3, h4, h5, h6')];
    for (const link of page.querySelectorAll('a')) {
        const to = link.getAttribute('href') || '';
        if (/^(https?:|mailto:)/i.test(to)) {
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
        } else if (to.startsWith('#')) {
            // (Not followed: what is after the # is caca's own link to a file.)
            link.addEventListener('click', (event) => {
                event.preventDefault();
                let name = to.slice(1);
                try { name = decodeURIComponent(name); } catch { /* as it is written */ }
                headings.find((heading) => slug(heading.textContent) === name.toLowerCase())?.scrollIntoView();
            });
        } else {
            link.removeAttribute('href');
        }
    }
    for (const image of page.querySelectorAll('img')) {
        const from = image.dataset.from;
        delete image.dataset.from;
        if (/^data:image\//i.test(from)) {
            image.src = from;
            continue;
        }
        const remote = /^(https?:)?\/\//i.test(from);
        const path = remote ? '' : pathOf(entry.path, from);
        const file = entries.find((one) => one.path === path && !one.encrypted);
        const type = PICTURES[path.split('.').pop().toLowerCase()];
        if (file && type) {
            // As text and not a blob: address, which would be this site's own
            // page if the picture, an SVG say, were opened in a tab.
            file.bytes().then((bytes) => dataAddress(new Blob([bytes], { type }))).then((address) => { image.src = address; }, () => {});
            continue;
        }
        // A picture from elsewhere would tell that site who opened the file.
        const label = image.alt || (remote ? from.split('/').pop() : from) || 'picture';
        const instead = document.createElement(remote && !image.closest('a') ? 'a' : 'span');
        instead.className = 'markdown-picture';
        instead.textContent = label;
        if (instead.localName === 'a') Object.assign(instead, { href: new URL(from, 'https://localhost').href, target: '_blank', rel: 'noopener noreferrer', title: 'Open this picture from its own site' });
        image.replaceWith(instead);
    }
    return page;
}
