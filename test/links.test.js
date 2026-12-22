import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressName, directLink, dispositionName } from '../site/src/links.js';

const cases = [
    ['https://github.com/o/r/blob/main/parts/a%20b.step', 'https://raw.githubusercontent.com/o/r/main/parts/a%20b.step'],
    ['github.com/o/r/raw/v1/a.stl', 'https://raw.githubusercontent.com/o/r/v1/a.stl'],
    ['https://gitlab.com/g/s/p/-/blob/main/parts/a%20b.stl', 'https://gitlab.com/api/v4/projects/g%2Fs%2Fp/repository/files/parts%2Fa%20b.stl/raw?ref=main', 'a b.stl'],
    ['https://www.dropbox.com/scl/fi/x1/part.f3d?rlkey=k&dl=0', 'https://dl.dropboxusercontent.com/scl/fi/x1/part.f3d?rlkey=k', 'part.f3d'],
    ['https://drive.google.com/file/d/ID_1/view?usp=sharing', 'https://drive.usercontent.google.com/download?id=ID_1&export=download&confirm=t'],
    ['https://codeberg.org/o/r/src/branch/main/a.stl', 'https://codeberg.org/o/r/raw/branch/main/a.stl'],
    // Sites that run what GitLab and Codeberg do.
    ['https://git.example.org/g/p/-/blob/main/a.stl', 'https://git.example.org/api/v4/projects/g%2Fp/repository/files/a.stl/raw?ref=main', 'a.stl'],
    ['https://git.example.org/o/r/src/tag/v1/parts/a.stl', 'https://git.example.org/o/r/raw/tag/v1/parts/a.stl'],
    ['https://bitbucket.org/o/r/src/master/parts/a.stl', 'https://bitbucket.org/o/r/raw/master/parts/a.stl'],
    ['https://example.com/a.3mf?x=1', 'https://example.com/a.3mf?x=1'],
    // The rest of a site's pages are left as they are.
    ['https://github.com/o/r', 'https://github.com/o/r'],
    ['https://github.com/o/r/releases/download/v1/a.zip', 'https://github.com/o/r/releases/download/v1/a.zip'],
    // Only the real site, not one named after it.
    ['https://github.com.example.com/o/r/blob/main/a.stl', 'https://github.com.example.com/o/r/blob/main/a.stl'],
];
for (const [link, url, name] of cases) {
    test(link, () => {
        const found = directLink(link);
        assert.equal(found.url, url);
        assert.equal(found.name, name);
    });
}
test('where a file is if Git LFS keeps it', () => {
    assert.equal(directLink('https://github.com/o/r/blob/main/a.stl').lfs, 'https://media.githubusercontent.com/media/o/r/main/a.stl');
    assert.equal(directLink('https://gitlab.com/g/p/-/blob/main/a.stl').lfs, 'https://gitlab.com/api/v4/projects/g%2Fp/repository/files/a.stl/raw?ref=main&lfs=true');
    assert.equal(directLink('https://codeberg.org/o/r/src/branch/main/a.stl').lfs, 'https://codeberg.org/o/r/media/branch/main/a.stl');
    assert.equal(directLink('https://example.com/a.stl').lfs, undefined);
});
test('links that are turned away', () => {
    assert.match(directLink('https://cad.onshape.com/documents/abc').refuse, /Export it as STEP/);
    for (const link of ['nonsense', 'javascript:alert(1)', 'file:///a.stl', 'http://localhost/a.stl', '']) assert.ok(directLink(link).refuse, link);
});
test('names', () => {
    assert.equal(dispositionName('attachment; filename="a b.stl"'), 'a b.stl');
    assert.equal(dispositionName("attachment; filename=x; filename*=UTF-8''%C3%A9.stl"), 'é.stl');
    assert.equal(dispositionName(null), '');
    assert.equal(addressName('https://example.com/a%20b.stl?x'), 'a b.stl');
});
