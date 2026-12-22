import assert from 'node:assert/strict';
import { test } from 'node:test';
import { people, peopleRow } from '../site/about.js';

const one = (login, contributions, type = 'User') => ({ login, contributions, type });

test('the people who made it, most commits first, and no programs', () => {
    assert.deepEqual(people([one('few', 2), one('github-actions[bot]', 90, 'Bot'), one('most', 40), one('claude', 60), one('ampagent', 50), one('renovate-bot', 9), one('some', 7)]), ['most', 'some', 'few']);
});
test('a name that is not one is left out', () => {
    assert.deepEqual(people([one('"><script>', 3), { type: 'Anonymous', name: 'x', contributions: 5 }]), []);
});
test('with nobody to name there is no row', () => {
    assert.equal(peopleRow([]), '');
    assert.match(peopleRow(['a', 'b']), /Made with .*🚀✨.* by<.*github\.com\/a".*github\.com\/b"/);
});
