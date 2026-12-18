// The GitHub Actions workflows keep four habits, so a change to one cannot quietly drop them:
// every action is pinned to a full commit (a tag can be moved to other code, a commit cannot),
// every workflow names its permissions and none of them is a write, no checkout leaves a token
// behind for later steps, and no workflow reads a secret (this repository's CI needs none).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./load-core');

const DIR = path.join(ROOT, '.github', 'workflows');

function problems(name, text) {
    const found = [];
    const lines = text.split('\n');
    lines.forEach((line, i) => {
        const uses = line.match(/^\s*(?:-\s*)?uses:\s*(\S+)/);
        if (!uses) return;
        if (!/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/.test(uses[1])) {
            found.push(`${name}:${i + 1} ${uses[1]} is not pinned to a full commit`);
        }
        if (/^actions\/checkout@/i.test(uses[1])) {
            // The step runs to the next list item at the same indent
            const indent = line.match(/^\s*/)[0].length;
            const rest = lines.slice(i + 1);
            const end = rest.findIndex(l => l.trim() !== '' && l.match(/^\s*/)[0].length <= indent && /^\s*-\s/.test(l));
            const step = rest.slice(0, end === -1 ? rest.length : end).join('\n');
            if (!/^\s*persist-credentials:\s*false\s*$/m.test(step)) {
                found.push(`${name}:${i + 1} checkout without persist-credentials: false`);
            }
        }
    });
    if (!/^permissions:/m.test(text)) found.push(`${name} names no permissions at the top`);
    if (/^\s*permissions:\s*write-all\s*$|^\s*[\w-]+:\s*write\s*$/m.test(text)) {
        found.push(`${name} gives a job write access`);
    }
    if (/\$\{\{[^}]*\bsecrets\b|\bsecrets:\s*inherit\b/.test(text)) found.push(`${name} reads a secret`);
    return found;
}

test('the workflow check catches a moved tag, a kept token, missing or write permissions and a secret', () => {
    const pinned = 'actions/checkout@' + 'a'.repeat(40);
    const top = 'permissions:\n  contents: read\n';
    assert.equal(problems('x.yml', 'permissions: write-all\njobs: {}\n').length, 1);
    assert.equal(problems('x.yml', `${top}jobs:\n  a:\n    permissions:\n      contents: write\n`).length, 1);
    assert.equal(problems('x.yml', `${top}jobs:\n  a:\n    steps:\n      - run: echo \${{ secrets.KEY }}\n`).length, 1);
    assert.equal(problems('x.yml', `${top}jobs:\n  a:\n    uses: ./.github/workflows/b.yml\n    secrets: inherit\n`).length, 2);
    assert.equal(problems('x.yml', 'jobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n').length, 3);
    assert.equal(problems('x.yml', `permissions:\n  contents: read\njobs:\n  a:\n    steps:\n      - uses: ${pinned}\n      - run: true\n`).length, 1);
    assert.deepEqual(problems('x.yml',
        `permissions:\n  contents: read\njobs:\n  a:\n    steps:\n      - uses: ${pinned} # v5\n        with:\n          persist-credentials: false\n      - run: true\n`), []);
});

test('every workflow pins its actions, names its permissions and keeps no token after checkout', () => {
    const files = fs.readdirSync(DIR).filter(f => /\.ya?ml$/.test(f));
    assert.ok(files.length > 0, 'no workflow files found');
    const all = files.flatMap(f => problems(f, fs.readFileSync(path.join(DIR, f), 'utf8')));
    assert.deepEqual(all, [], all.join('\n'));
});
