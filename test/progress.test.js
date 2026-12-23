import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { followProgress, percentOf, progressText } from '../viewer/src/progress.js';

const shares = (events) => { const next = followProgress(); return events.map((event) => next(event).share); };
const texts = (events) => { const next = followProgress(); return events.map((event) => next(event).text); };
const reading = (share) => ({ stage: 'reading', share });
const meshing = (done, total, share) => ({ stage: 'meshing', name: 'Lid', done, total, share });
const coming = (received, total) => ({ stage: 'downloading', received, total });

describe('how far an opening is', () => {
    it('goes by the share of the whole, and never back', () => {
        assert.deepEqual(shares([reading(0), reading(0.4), reading(0.3), meshing(1, 10, 0.5), meshing(2, 10), reading(), reading(1)]), [0, 0.4, 0.4, 0.5, 0.5, 0.5, 1]);
    });
    it('keeps the share between 0 and 1, and passes over what is not one', () => {
        assert.deepEqual(shares([reading(-1), reading(0.2), reading(NaN), reading(Infinity), reading('0.9'), reading(null), reading(7)]), [0, 0.2, 0.2, 0.2, 0.2, 0.2, 1]);
    });
    it('without one goes by the step, where that says', () => {
        assert.deepEqual(shares([coming(0, 200), coming(50, 200), coming(40, 200), coming(300, 200)]), [0, 0.25, 0.25, 1]);
        assert.deepEqual(shares([reading(), meshing(1, 4), meshing(2, 4), { stage: 'asking', name: 'Lamp' }]), [null, 0.25, 0.5, null]);
        assert.deepEqual(shares([coming(50, 0), { stage: 'placing', name: 'Lid' }, { stage: 'placing', done: 1, total: 2 }]), [null, null, 0.5]);
    });
    it('starts again with the next step, and with the next download', () => {
        assert.deepEqual(shares([coming(130, 130), coming(0, 4000), coming(1000, 4000), meshing(1, 10), reading(0.05)]), [1, 0, 0.25, 0.1, 0.05]);
    });
    it('does not call one thing out of one all of it', () => {
        assert.deepEqual(shares([meshing(1, 1)]), [null]);
    });
    it('shows a download while the share is still 0', () => {
        assert.deepEqual(shares([reading(0), coming(50, 200), reading(0.1)]), [0, 0.25, 0.1]);
    });
    it('says when a step is new', () => {
        const next = followProgress();
        const events = [coming(0, 9), coming(5, 9), reading(0.1), reading(0.2), { stage: 'reading', what: 'assembly' }, meshing(1, 3), meshing(2, 3)];
        assert.deepEqual(events.map((event) => next(event).fresh), [true, false, true, false, true, true, false]);
    });
});

describe('what an opening says', () => {
    it('has a percentage where the share is known and nothing else is counted', () => {
        assert.deepEqual(texts([reading(), reading(0.429), reading(), meshing(3, 20, 0.5)]), ['Reading the design…', 'Reading the design… 42%', 'Reading the design… 42%', 'Meshing Lid (3 of 20)…']);
        assert.deepEqual(texts([{ ...coming(1048576, 2097152), share: 0.1 }]), ['Downloading 1.0 MB of 2.0 MB…']);
    });
    it('says 100% only at the end', () => {
        assert.deepEqual([0, 0.57, 0.999, 1].map(percentOf), [0, 57, 99, 100]);
    });
    it('leaves the words themselves as they were', () => {
        for (const [event, words] of [
            [coming(1048576, 0), 'Downloading 1.0 MB…'],
            [coming(1048576, 3145728), 'Downloading 1.0 MB of 3.0 MB…'],
            [{ stage: 'unpacking', name: 'a.step' }, 'Unpacking…'],
            [{ stage: 'unpacking', what: 'parts' }, 'Unpacking the parts…'],
            [{ stage: 'asking', name: 'Lamp' }, 'Reading Lamp…'],
            [{ stage: 'asking', name: 'Lamp', slow: true }, 'Still reading Lamp…'],
            [{ stage: 'placing', name: 'Lid' }, 'Placing Lid…'],
            [{ stage: 'placing', done: 2, total: 5 }, 'Placing parts (2 of 5)…'],
            [meshing(3, 20), 'Meshing Lid (3 of 20)…'],
            [reading(0.4), 'Reading the design…'],
            [{ stage: 'reading', what: 'assembly' }, 'Reading the assembly…'],
        ]) assert.equal(progressText(event), words);
    });
});
