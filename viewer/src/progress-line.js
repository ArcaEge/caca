import { el, showText } from './dom.js';
import { followProgress, percentOf } from './progress.js';

let lines = 0;

// Gives `line`, an element with a line of text, a slim bar for while a file is
// opening. The bar comes right after it, inside a .cad-root:
//
// - work(text): something has begun, and there is no telling how far it is
// - follow(event): what one of unc's progress events says of it
// - say(text): it is over, or went wrong: just the text, with no bar
export function progressLine(line) {
    const bar = el('div', 'cad-progress');
    const fill = el('div', 'cad-progress-fill');
    bar.hidden = true;
    bar.append(fill);
    line.id ||= `cad-progress-${++lines}`;
    for (const [name, value] of [['role', 'progressbar'], ['aria-valuemin', 0], ['aria-valuemax', 100], ['aria-labelledby', line.id]]) bar.setAttribute(name, value);
    // The line changes many times a second, which is too much to read out, so
    // while a file is opening only each new step is, from here.
    const aloud = el('span', 'cad-progress-aloud');
    aloud.setAttribute('role', 'status');
    line.after(bar, aloud);

    let next = followProgress();
    let shown = null;
    function draw(text, share) {
        line.setAttribute('aria-live', 'off');
        showText(line, text);
        bar.hidden = false;
        bar.classList.toggle('is-unknown', share === null);
        if (share === null) {
            bar.removeAttribute('aria-valuenow');
            fill.style.transform = '';
        } else {
            bar.setAttribute('aria-valuenow', percentOf(share));
            // Where the bar starts again it jumps there, as sliding back would
            // look like losing ground.
            const jumps = shown === null || share < shown;
            if (jumps) fill.style.transition = 'none';
            fill.style.transform = `translateX(${(share - 1) * 100}%)`;
            if (jumps) {
                fill.getBoundingClientRect();
                fill.style.transition = '';
            }
        }
        shown = share;
    }

    let begun = '';
    return {
        work(text) {
            next = followProgress();
            draw(text, null);
            // A count that goes up isn't something new.
            const what = text.replace(/ \([^)]*\)/, '');
            if (what !== begun) aloud.textContent = text;
            begun = what;
        },
        follow(event) {
            const { share, text, fresh } = next(event);
            draw(text, share);
            if (fresh) aloud.textContent = text;
            begun = '';
        },
        say(text) {
            next = followProgress();
            shown = null;
            begun = '';
            bar.hidden = true;
            aloud.textContent = '';
            line.removeAttribute('aria-live');
            showText(line, text);
        },
    };
}
