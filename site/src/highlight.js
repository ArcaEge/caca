import hljs from 'highlight.js/lib/common';
import arduino from 'highlight.js/lib/languages/arduino';

hljs.registerLanguage('arduino', arduino);

// Puts the code in an element in colours, if `language` is one there are colours
// for. highlight.js escapes the text, so nothing in it becomes part of the page.
export function colour(element, language) {
    if (!hljs.getLanguage(language)) return;
    element.innerHTML = hljs.highlight(element.textContent, { language, ignoreIllegals: true }).value;
}
