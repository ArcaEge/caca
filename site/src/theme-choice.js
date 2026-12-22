// The theme picked in the bar, kept for next time. No choice follows the
// system. themes.css holds the themes.
const KEY = 'caca-theme';
const list = document.getElementById('theme');
const known = (name) => [...list.options].some((option) => option.value === name);
const apply = (name) => { if (name) document.documentElement.dataset.theme = name; else delete document.documentElement.dataset.theme; };

let saved = '';
try { saved = localStorage.getItem(KEY) || ''; } catch { /* storage is off */ }
if (!known(saved)) saved = '';
list.value = saved;
apply(saved);
list.addEventListener('change', () => {
    apply(list.value);
    try { localStorage.setItem(KEY, list.value); } catch { /* kept until the page closes */ }
});
