// The fact record (Decision 19): run with `node --test tests/`.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadCore, loadFacts, seeded } = require('./load-core');

const core = loadCore();
const F = loadFacts();
const DAY = 20400;
const FAST = 1500;
const SLOW = 4500;

function factOf(rec, op, key) {
    return rec.facts[op][F.TABLE[op].findIndex(f => f.key === key)];
}

test('the fact table is every problem the levels can give, once, in a fixed order', () => {
    const sizes = Object.fromEntries(F.OPS.map(op => [op, F.TABLE[op].length]));
    // Changing these numbers changes the record format: bump FORMAT.
    assert.deepEqual(sizes, { addition: 100, subtraction: 145, multiplication: 90, division: 142 });
    for (const op of F.OPS) {
        const keys = new Set(F.TABLE[op].map(f => f.key));
        assert.equal(keys.size, F.TABLE[op].length);
        for (let level = 1; level <= 4; level++) {
            for (const p of core.problemsAt(op, level)) {
                assert.ok(keys.has(core.normalizeProblem(p.num1, p.num2, p.operator)), `${p.num1} ${p.operator} ${p.num2}`);
            }
        }
    }
});

test('a record survives the trip through Compass unchanged, and a damaged one is refused', () => {
    const rand = seeded(1);
    const rec = F.create(DAY);
    for (const op of F.OPS) {
        for (const f of F.TABLE[op]) {
            if (rand() < 0.5) F.recordAnswer(rec, op, f.key, rand() < 0.8, rand() < 0.5 ? FAST : SLOW, DAY + Math.floor(rand() * 40));
        }
    }
    rec.grad.multiplication = { step: 2, next: DAY + 77 };
    rec.typing = Math.round(rec.typing / 100) * 100; // kept to the nearest 0.1 s
    const text = F.encode(rec);
    assert.match(text, /^[A-Za-z0-9_~.,-]+$/, 'only characters that need no escaping in a URL');
    assert.ok(text.length < 2600, `record is ${text.length} characters`);
    const back = F.decode(text);
    assert.deepEqual(JSON.parse(JSON.stringify(back)), JSON.parse(JSON.stringify(rec)));
    assert.equal(F.decode(''), null);
    assert.equal(F.decode(null), null);
    assert.equal(F.decode('garbage'), null);
    assert.equal(F.decode(text.slice(0, -5)), null, 'a truncated record is refused');
    assert.equal(F.decode('9' + text.slice(1)), null, 'an unknown format is refused');
});

test('a fact moves Unseen → Learning → Fluent → Mastered, and a miss sends it back', () => {
    const rec = F.create(DAY);
    const op = 'multiplication';
    const key = core.normalizeProblem(8, 7, '×');
    const f = factOf(rec, op, key);
    F.recordAnswer(rec, op, key, false, FAST, DAY);
    assert.equal(f.s, F.LEARNING);
    F.recordAnswer(rec, op, key, true, FAST, DAY);
    assert.equal(f.s, F.LEARNING, 'one fast answer is not enough');
    F.recordAnswer(rec, op, key, true, SLOW, DAY);
    assert.equal(f.n, 0, 'a slow answer breaks the run');
    F.recordAnswer(rec, op, key, true, FAST, DAY);
    F.recordAnswer(rec, op, key, true, FAST, DAY);
    assert.equal(f.s, F.FLUENT);
    assert.equal(f.due, DAY + 1);
    F.recordAnswer(rec, op, key, true, FAST, DAY);
    assert.equal(f.d, 1, 'fast again the same day is not another day');
    F.recordAnswer(rec, op, key, true, FAST, DAY + 1);
    assert.equal(f.d, 2);
    assert.equal(f.s, F.FLUENT);
    F.recordAnswer(rec, op, key, true, FAST, f.due);
    assert.equal(f.s, F.MASTERED, 'fluent on 3 separate days');
    const gap = f.due - (DAY + 1 + 3);
    assert.ok(gap >= 7, `next review ${gap} days on`);
    F.recordAnswer(rec, op, key, false, FAST, f.due);
    assert.equal(f.s, F.LEARNING, 'a wrong answer is a slip');
    assert.equal(f.x, 1);
});

test('a slow answer on a mastered fact steps it down to Fluent; one fast answer the next day restores it', () => {
    const rec = F.create(DAY);
    const op = 'multiplication';
    const key = core.normalizeProblem(8, 7, '×');
    const f = factOf(rec, op, key);
    f.s = F.MASTERED; f.d = 3; f.i = 4; f.due = DAY;
    // Back from a week away: right, but slow.
    F.recordAnswer(rec, op, key, true, SLOW, DAY + 7);
    assert.equal(f.s, F.FLUENT, 'not sent back to Learning');
    assert.equal(f.due, DAY + 8, 'asked again the next day');
    assert.equal(f.x, 1);
    F.recordAnswer(rec, op, key, true, FAST, DAY + 8);
    assert.equal(f.s, F.MASTERED);
    // Slow on a Fluent fact is still a slip.
    f.s = F.FLUENT; f.d = 1; f.due = DAY + 9;
    F.recordAnswer(rec, op, key, true, SLOW, DAY + 9);
    assert.equal(f.s, F.LEARNING);
});

test('fast and right on first sight counts as two days; one more later day masters it', () => {
    const rec = F.create(DAY);
    const key = core.normalizeProblem(6, 9, '×');
    const f = factOf(rec, 'multiplication', key);
    F.recordAnswer(rec, 'multiplication', key, true, FAST, DAY);
    assert.equal(f.s, F.FLUENT);
    assert.equal(f.due, DAY + 3);
    F.recordAnswer(rec, 'multiplication', key, true, FAST, DAY + 1);
    assert.equal(f.s, F.FLUENT, 'before its review date nothing changes');
    F.recordAnswer(rec, 'multiplication', key, true, FAST, DAY + 3);
    assert.equal(f.s, F.MASTERED);
});

test('a fact that slipped before comes back sooner', () => {
    const rec = F.create(DAY);
    const op = 'addition';
    const [a, b] = [F.TABLE[op][40], F.TABLE[op][41]];
    const fa = factOf(rec, op, a.key), fb = factOf(rec, op, b.key);
    fa.s = fb.s = F.MASTERED; fa.d = fb.d = 3; fa.i = fb.i = 2; fa.due = fb.due = DAY;
    fb.x = 1;
    F.recordAnswer(rec, op, a.key, true, FAST, DAY);
    F.recordAnswer(rec, op, b.key, true, FAST, DAY);
    assert.ok(fb.due - DAY < fa.due - DAY, `${fb.due - DAY} vs ${fa.due - DAY}`);
});

test('a slow typist is judged against their own typing speed, within limits', () => {
    const rec = F.create(DAY);
    assert.equal(F.fluentLimit(rec), 3000);
    const rule = F.TABLE.multiplication.filter(f => f.trivial);
    rule.forEach(f => F.recordAnswer(rec, 'multiplication', f.key, true, 3200, DAY));
    assert.ok(F.fluentLimit(rec) > 4000 && F.fluentLimit(rec) <= 6000, `limit ${F.fluentLimit(rec)}`);
    rule.forEach(f => F.recordAnswer(rec, 'multiplication', f.key, true, 15000, DAY));
    assert.equal(F.fluentLimit(rec), 6000, 'never more than 6 s');
});

test('a practice day: 10 problems, the weakest facts 2 or 3 times and apart, few rule facts', () => {
    const rand = seeded(4);
    for (let run = 0; run < 200; run++) {
        const rec = F.create(DAY);
        const op = 'multiplication';
        // Fluent on most facts, weak on the 8s and 9s.
        F.TABLE[op].forEach(f => {
            const weak = [f.num1, f.num2].some(n => n === 8 || n === 9) && f.answer > 20;
            const x = factOf(rec, op, f.key);
            if (weak) { x.s = F.LEARNING; x.w = 4 + Math.floor(rand() * 8); x.due = DAY; }
            else { x.s = F.MASTERED; x.d = 3; x.i = 3; x.due = DAY + 1 + Math.floor(rand() * 20); }
        });
        const plan = F.planSession(rec, op, DAY, rand);
        assert.equal(plan.length, F.SESSION);
        const keys = plan.map(p => p.key);
        const weakAsked = keys.filter(k => factOf(rec, op, k).s === F.LEARNING);
        assert.ok(weakAsked.length >= 6, `only ${weakAsked.length} weak asks`);
        assert.ok(new Set(weakAsked).size <= 4, 'at most 4 focus facts a day');
        for (let i = 0; i < keys.length; i++) {
            for (let j = i + 1; j < Math.min(keys.length, i + 3); j++) {
                assert.notEqual(keys[i], keys[j], `same fact within 3: ${keys.join(' ')}`);
            }
        }
        assert.ok(plan.filter(p => F.TABLE[op].find(f => f.key === p.key).trivial).length <= 3);
        for (const p of plan) {
            const product = { '×': p.num1 * p.num2 }[p.operator];
            assert.equal(product, p.answer);
        }
    }
});

test('a first practice day introduces the easiest facts first', () => {
    const rec = F.create(DAY);
    for (const op of F.OPS) {
        const plan = F.planSession(rec, op, DAY, seeded(5));
        assert.equal(plan.length, F.SESSION);
        assert.ok(plan.every(p => F.TABLE[op].find(f => f.key === p.key).tier <= 2), op);
    }
});

test('an operation graduates at 95% mastered, rests, and comes back after a bad check-in', () => {
    const rec = F.create(DAY);
    const op = 'division';
    const facts = rec.facts[op];
    facts.forEach(f => { f.s = F.MASTERED; f.d = 3; f.i = 4; f.due = DAY + 30; });
    facts[0].s = F.LEARNING;
    assert.equal(F.finishPart(rec, op, 'practice', [], DAY), null, 'one fact still Learning');
    facts[0].s = F.FLUENT;
    assert.equal(F.finishPart(rec, op, 'practice', [], DAY), 'graduated');
    assert.equal(F.todayKind(rec, op, DAY + 1), 'rest');
    assert.equal(F.todayKind(rec, op, DAY + 7), 'checkin');
    assert.equal(F.dueDays(rec, DAY + 1)[op], DAY + 7);
    assert.equal(F.dueDays(rec, DAY + 1).addition, DAY + 1, 'an operation still in practice is due every day');

    const plan = F.planCheckin(rec, op, DAY + 7, seeded(6));
    assert.equal(plan.length, 10);
    const good = plan.map((p, i) => ({ key: p.key, fluent: i !== 3 }));
    assert.equal(F.finishPart(rec, op, 'checkin', good, DAY + 7), 'kept', 'one slip is allowed');
    assert.equal(F.todayKind(rec, op, DAY + 20), 'rest');
    assert.equal(F.todayKind(rec, op, DAY + 21), 'checkin', 'the next check-in is 2 weeks on');

    const bad = plan.map((p, i) => ({ key: p.key, fluent: i > 1 }));
    assert.equal(F.finishPart(rec, op, 'checkin', bad, DAY + 21), 'back');
    assert.equal(F.todayKind(rec, op, DAY + 22), 'practice');
});

test('a good check-in moves overdue, never-slipped mastered facts out without asking them all', () => {
    const rec = F.create(DAY);
    const op = 'addition';
    rec.facts[op].forEach(f => { f.s = F.MASTERED; f.d = 3; f.i = 5; f.due = DAY; });
    rec.facts[op][0].x = 1; // slipped once: not covered by the sample
    rec.grad[op] = { step: 1, next: DAY };
    const plan = F.planCheckin(rec, op, DAY, seeded(7));
    const asked = new Set(plan.map(p => p.key));
    assert.equal(F.finishPart(rec, op, 'checkin', plan.map(p => ({ key: p.key, fluent: true })), DAY), 'kept');
    const moved = rec.facts[op].filter((f, i) => !asked.has(F.TABLE[op][i].key) && f.due > DAY).length;
    assert.ok(moved >= 80, `${moved} moved out`);
    if (!asked.has(F.TABLE[op][0].key)) assert.equal(rec.facts[op][0].due, DAY, 'a fact that slipped before must be asked');
});

test('a mixed queue follows each operation\'s own count', () => {
    const queue = core.buildMixedQueue(['addition', 'division', 'multiplication'], { addition: 15, division: 10, multiplication: 15 }, seeded(8));
    assert.equal(queue.filter(q => q === 'division').length, 10);
    assert.equal(queue.filter(q => q === 'addition').length, 15);
    for (let i = 1; i < queue.length; i++) {
        if (queue[i] === queue[i - 1]) {
            // allowed only once a single operation is left
            assert.ok(queue.slice(i).every(q => q === queue[i]));
        }
    }
});

test('the mastery report lists every fact with its stage, by operation, families together (Decision 32)', () => {
    const rec = F.create(DAY);
    const at = (op, key) => rec.facts[op][F.TABLE[op].findIndex(f => f.key === key)];
    at('multiplication', '7,8,×').s = F.MASTERED;
    at('multiplication', '6,7,×').s = F.LEARNING;
    at('division', '56,8,÷').s = F.FLUENT;
    const r = JSON.parse(JSON.stringify(F.masteryReport(rec))); // as Compass reads it
    assert.equal(r.kind, 'mastery');
    assert.equal(r.title, 'Math facts');
    assert.deepEqual(r.groups.map(g => g.name), ['Addition', 'Subtraction', 'Multiplication', 'Division']);
    assert.deepEqual(r.groups.map(g => g.items.length), [100, 145, 90, 142]);
    const all = r.groups.flatMap(g => g.items);
    assert.ok(all.every(i => ['unseen', 'learning', 'fluent', 'mastered'].includes(i.stage)));
    assert.ok(all.every(i => i.label.length <= 60));
    const find = label => all.find(i => i.label === label);
    assert.equal(find('7 × 8 = 56').stage, 'mastered');
    assert.equal(find('6 × 7 = 42').stage, 'learning');
    assert.equal(find('56 ÷ 8 = 7').stage, 'fluent');
    assert.equal(find('12 − 5 = 7').stage, 'unseen');
    assert.equal(find('3 + 8 = 11').stage, 'unseen');
    assert.equal(new Set(all.map(i => i.label)).size, all.length, 'each fact once');
    // Subtraction and division run by what is taken away or divided by, so
    // the − 3 and ÷ 7 families sit together in the chart.
    const sub = r.groups[1].items.map(i => i.label);
    assert.deepEqual(sub.slice(0, 3), ['2 − 1 = 1', '3 − 1 = 2', '4 − 1 = 3']);
    const div = r.groups[3].items.map(i => Number(i.label.split(' ')[2]));
    assert.deepEqual(div, [...div].sort((a, b) => a - b));
    assert.ok(JSON.stringify(r).length < 30000, 'small enough for every session');
});

test('each answer carries a stable question id and skill for Compass (Decision 33)', () => {
    // One spelling per fact: 7 × 8 and 8 × 7 are one fact here, so one id.
    assert.equal(F.questionId('multiplication', 7, 8), '7x8');
    assert.equal(F.questionId('multiplication', 8, 7), '7x8');
    assert.equal(F.questionId('addition', 9, 4), '4+9');
    assert.equal(F.questionId('subtraction', 13, 6), '13-6');
    assert.equal(F.questionId('division', 56, 8), '56/8');
    // The skill is the operation and its table: the larger number for the
    // two that commute, the number taken away or divided by for the others.
    assert.equal(F.questionSkill('multiplication', 7, 8), 'multiply:8');
    assert.equal(F.questionSkill('multiplication', 8, 7), 'multiply:8');
    assert.equal(F.questionSkill('addition', 7, 3), 'add:7');
    assert.equal(F.questionSkill('subtraction', 13, 6), 'subtract:6');
    assert.equal(F.questionSkill('division', 56, 8), 'divide:8');
    assert.equal(F.questionSkill('multiplication', 0, 5), 'multiply:5');
    // Every fact has its own id, in plain characters, within the contract's limit.
    const ids = [];
    for (const op of F.OPS) {
        for (const f of F.TABLE[op]) {
            const id = F.questionId(op, f.num1, f.num2);
            const skill = F.questionSkill(op, f.num1, f.num2);
            assert.match(id, /^\d+[+\-x/]\d+$/);
            assert.match(skill, /^(add|subtract|multiply|divide):\d+$/);
            assert.ok(id.length <= 100 && skill.length <= 100);
            ids.push(id);
        }
    }
    assert.equal(new Set(ids).size, 477, 'each fact once');
});

test("the day is Compass's when it sends one, the device's otherwise (Decision 34)", () => {
    const device = F.localDay(new Date(2026, 10, 15, 23, 30)); // the device says 15 Nov
    assert.equal(F.isoDay(device), '2026-11-15');
    // Compass counts days in the school's time zone: its day wins.
    assert.equal(F.isoDay(F.dayFrom('2026-11-16', device)), '2026-11-16');
    assert.equal(F.dayFrom('2026-11-15', device), device);
    assert.equal(F.dayFrom('2026-11-16', device), device + 1);
    // Missing or not a real day: the device's day, as before.
    for (const bad of [null, undefined, '', 'today', '2026-11-16T08:00:00Z', '2026-02-30', '2026-13-01', '16/11/2026', '20261116', ' 2026-11-16']) {
        assert.equal(F.dayFrom(bad, device), device, String(bad));
    }
});

// As Compass or the page would read it (the rules run in their own realm).
const startLevels = (student, today) => JSON.parse(JSON.stringify(F.startLevels(student, today)));

test('a new learner starts each operation at a level their grade suggests, never the top one (Decision 35)', () => {
    const all = n => ({ addition: n, subtraction: n, multiplication: n, division: n });
    // Nothing known about the learner: level 1, as before.
    for (const s of [null, undefined, {}, { grade: '' }, { grade: 'fifth' }, { grade: 5.5 }, { grade: '-2' }, 'x', []]) {
        assert.deepEqual(startLevels(s, DAY), all(1), JSON.stringify(s));
    }
    // A grade that is not text or a number is not read at all.
    for (const g of [[5], { toString: 1, valueOf: 1 }, true]) assert.deepEqual(startLevels({ grade: g }, DAY), all(1));
    assert.deepEqual(startLevels({ grade: 'K' }, DAY), all(1));
    assert.deepEqual(startLevels({ grade: '1' }, DAY), all(1));
    assert.deepEqual(startLevels({ grade: '2' }, DAY), { addition: 2, subtraction: 2, multiplication: 1, division: 1 });
    assert.deepEqual(startLevels({ grade: '3' }, DAY), { addition: 3, subtraction: 3, multiplication: 1, division: 1 });
    assert.deepEqual(startLevels({ grade: '4' }, DAY), { addition: 3, subtraction: 3, multiplication: 2, division: 2 });
    assert.deepEqual(startLevels({ grade: '5' }, DAY), all(3));
    assert.deepEqual(startLevels({ grade: ' 5 ' }, DAY), all(3));
    assert.deepEqual(startLevels({ grade: 5 }, DAY), all(3));
    assert.deepEqual(startLevels({ grade: '12' }, DAY), all(3));
    for (let g = 0; g <= 12; g++) {
        for (const l of Object.values(startLevels({ grade: String(g) }, DAY))) assert.ok(l >= 1 && l <= 3);
    }
});

test('a recent low outside math score starts a new learner one level lower; a high one never raises it (Decision 35)', () => {
    const all = n => ({ addition: n, subtraction: n, multiplication: n, division: n });
    const math = (percentile, daysAgo = 30, extra = {}) =>
        ({ source: 'map_growth', subject: 'math', score: 200, percentile, testDate: F.isoDay(DAY - daysAgo), ...extra });
    const start = (...scores) => startLevels({ grade: '5', testScores: scores }, DAY);
    assert.deepEqual(start(math(24)), all(2));
    assert.deepEqual(start(math(25)), all(3));
    assert.deepEqual(start(math(99)), all(3));
    // Never below level 1.
    assert.deepEqual(startLevels({ grade: '2', testScores: [math(10)] }, DAY), all(1));
    // Only math, only with a percentile, only from the last year, never from the future.
    assert.deepEqual(start({ ...math(5), subject: 'reading' }), all(3));
    assert.deepEqual(start({ ...math(5), percentile: undefined }), all(3));
    assert.deepEqual(start({ ...math(5), percentile: '5' }), all(3));
    assert.deepEqual(start(math(5, 366)), all(3));
    assert.deepEqual(start(math(5, 365)), all(2));
    assert.deepEqual(start(math(5, -1)), all(3));
    assert.deepEqual(start({ ...math(5), testDate: 'last spring' }), all(3));
    // The newest math score is the one that counts, whatever the order.
    assert.deepEqual(start(math(60, 20), math(5, 200)), all(3));
    assert.deepEqual(start(math(5, 200), math(60, 20)), all(3));
    assert.deepEqual(start(math(5, 20), math(60, 200)), all(2));
    // A score without a grade places nobody, and a damaged list is ignored.
    assert.deepEqual(startLevels({ testScores: [math(5)] }, DAY), all(1));
    assert.deepEqual(startLevels({ grade: '5', testScores: 'none' }, DAY), all(3));
    assert.deepEqual(startLevels({ grade: '5', testScores: [null, 7, {}] }, DAY), all(3));
    assert.deepEqual(start({ ...math(5), subject: { toString: 1, valueOf: 1 } }), all(3));
    assert.deepEqual(start({ ...math(5), subject: ['math'] }), all(3));
});

test("the learner's first name, for the results screen (Decision 35)", () => {
    assert.equal(F.firstName({ name: 'Avery Example' }), 'Avery');
    assert.equal(F.firstName({ name: '  Zoë  ' }), 'Zoë');
    assert.equal(F.firstName({ name: 'A'.repeat(60) }), 'A'.repeat(24));
    for (const s of [null, undefined, {}, { name: '' }, { name: '   ' }, { name: 42 }, { name: null }]) {
        assert.equal(F.firstName(s), '');
    }
});

test('the staircase can start above level 1 and still drops on a miss (Decision 35)', () => {
    assert.equal(core.newState().level, 1);
    assert.equal(core.newState(3).level, 3);
    for (const bad of [0, -1, 5, 2.5, '3', null, NaN]) assert.equal(core.newState(bad).level, 1, String(bad));
    const s = core.newState(3);
    core.recordAnswer(s, false, false);
    assert.equal(s.level, 2);
    // Climbing back into the level slipped out of takes 3 fluent answers, not 2.
    core.recordAnswer(s, true, true);
    core.recordAnswer(s, true, true);
    assert.equal(s.level, 2);
    core.recordAnswer(s, true, true);
    assert.equal(s.level, 3);
});

// Decision 37: a learner who gets every fact right but often answers slowly
// (out loud, or looking away) kept the same few easy facts for weeks, because
// each slow answer made a fact weaker and no new facts came while six or more
// were being learned.
test('a right answer after half a minute changes nothing; a wrong one still counts (Decision 37)', () => {
    const rec = F.create(DAY);
    const op = 'multiplication';
    F.recordAnswer(rec, op, '6,7,×', true, 45000, DAY);
    assert.equal(factOf(rec, op, '6,7,×').s, F.UNSEEN, 'a right answer after 45 s is not recorded');
    F.recordAnswer(rec, op, '6,7,×', true, SLOW, DAY);
    assert.equal(factOf(rec, op, '6,7,×').s, F.LEARNING, 'right but slow is practised until fast');
    F.recordAnswer(rec, op, '6,8,×', false, 45000, DAY);
    assert.equal(factOf(rec, op, '6,8,×').s, F.LEARNING, 'a wrong answer counts however slow');
    assert.ok(factOf(rec, op, '6,8,×').w >= 4);
});

test('new facts keep coming while many facts are right but not yet fast (Decision 37)', () => {
    const rand = seeded(9);
    for (let run = 0; run < 100; run++) {
        const rec = F.create(DAY);
        const op = 'division';
        // Twelve facts right but not yet fast (one slow answer each), the
        // rest of the first two tiers known.
        let learning = 0;
        F.TABLE[op].forEach(f => {
            const x = factOf(rec, op, f.key);
            if (f.tier > 2) return;
            if (learning < 12 && !f.trivial) { x.s = F.LEARNING; x.w = 2; x.due = DAY; learning++; }
            else { x.s = F.MASTERED; x.d = 3; x.i = 3; x.due = DAY + 1 + Math.floor(rand() * 20); }
        });
        const plan = F.planSession(rec, op, DAY, rand);
        assert.equal(plan.length, F.SESSION);
        const fresh = plan.filter(p => factOf(rec, op, p.key).s === F.UNSEEN);
        assert.ok(fresh.length >= 2, `only ${fresh.length} new facts: ${plan.map(p => p.key).join(' ')}`);
    }
});

test('rule facts (n × 1, n × 0) come after every other new fact (Decision 37)', () => {
    const rec = F.create(DAY);
    const op = 'multiplication';
    F.TABLE[op].forEach(f => {
        if (f.tier <= 2 && !f.trivial) Object.assign(factOf(rec, op, f.key), { s: F.MASTERED, d: 3, i: 3, due: DAY + 30 });
    });
    const plan = F.planSession(rec, op, DAY, seeded(3));
    const fresh = plan.filter(p => factOf(rec, op, p.key).s === F.UNSEEN).map(p => F.TABLE[op].find(f => f.key === p.key));
    assert.ok(fresh.length > 0);
    assert.ok(fresh.every(f => !f.trivial && f.tier === 3), fresh.map(f => f.key).join(' '));
});

test('an always-right learner who is often slow still moves through the table (Decision 37)', () => {
    const rand = seeded(11);
    const rec = F.create(DAY);
    const op = 'multiplication';
    const unseenBy = [];
    for (let day = DAY; day < DAY + 20; day++) {
        const plan = F.planSession(rec, op, day, rand);
        // Half the answers slow, one in ten after the learner looked away.
        plan.forEach(p => F.recordAnswer(rec, op, p.key, true, rand() < 0.1 ? 60000 : rand() < 0.5 ? 6500 : FAST, day));
        unseenBy.push(F.counts(rec, op).unseen);
    }
    for (let k = 1; k < unseenBy.length; k++) {
        assert.ok(unseenBy[k] < unseenBy[k - 1] || unseenBy[k] === 0, `day ${k + 1} brought no new facts: ${unseenBy.join(' ')}`);
    }
});

test('new facts still wait while several facts are being missed (Decision 37)', () => {
    const rec = F.create(DAY);
    const op = 'division';
    let missed = 0;
    F.TABLE[op].forEach(f => {
        const x = factOf(rec, op, f.key);
        if (f.tier > 2) return;
        if (missed < 6 && !f.trivial) { x.s = F.LEARNING; x.w = 4; x.due = DAY; missed++; }
        else { x.s = F.MASTERED; x.d = 3; x.i = 3; x.due = DAY + 30; }
    });
    const plan = F.planSession(rec, op, DAY, seeded(2));
    assert.equal(plan.filter(p => factOf(rec, op, p.key).s === F.UNSEEN).length, 0);
});

test('a right answer with no time changes nothing, as one slowed by the microphone is sent (Decision 38)', () => {
    const rec = F.create(DAY);
    const op = 'subtraction';
    F.recordAnswer(rec, op, '4,1,−', true, null, DAY);
    assert.equal(factOf(rec, op, '4,1,−').s, F.UNSEEN);
    F.recordAnswer(rec, op, '4,1,−', true, FAST, DAY);
    assert.equal(factOf(rec, op, '4,1,−').s, F.FLUENT);
    F.recordAnswer(rec, op, '4,1,−', true, null, DAY + 3);
    assert.equal(factOf(rec, op, '4,1,−').s, F.FLUENT, 'an untimed answer neither demotes nor credits');
    F.recordAnswer(rec, op, '4,1,−', false, null, DAY + 3);
    assert.equal(factOf(rec, op, '4,1,−').s, F.LEARNING, 'a wrong answer still counts');
});
