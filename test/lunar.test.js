// The computed lunar layer vs pinned Jantri data:
//  - every printed massia/purnmashi day of 549, 557 and 558
//  - every tithi-rule event across all pinned years,
//    including Dussehra & Bandi Chhor, which use calibrated festival rules
//    (aparahna / pradosh windows with the Jantri's own tiebreaks).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/engine.js';

const engine = new Engine();

// (previously Dussehra/Bandi Chhor 558 diverged under the plain udaya rule; both now use
// calibrated festival rules — pradosh for Diwali, aparahna for Dussehra — and match exactly)
const KNOWN_1DAY = new Set();

// Every massia/purnmashi mark printed on the official calendars. 557 comes from its pinned
// file; 549 and 558 were read off the wall-calendar grids.
const PRINTED = {
  549: {
    // the repeated (vridhi) massia of January 2018 is printed on both days
    massia: ['2017-03-28', '2017-04-26', '2017-05-25', '2017-06-24', '2017-07-23', '2017-08-21', '2017-09-20', '2017-10-19', '2017-11-18', '2017-12-18', '2018-01-16', '2018-01-17', '2018-02-15'],
    purnmashi: ['2017-04-11', '2017-05-10', '2017-06-09', '2017-07-09', '2017-08-07', '2017-09-06', '2017-10-05', '2017-11-04', '2017-12-03', '2018-01-02', '2018-01-31', '2018-03-01'],
  },
  557: engine.pinned.get(557),
  558: {
    massia: ['2026-03-19', '2026-04-17', '2026-05-16', '2026-06-15', '2026-07-14', '2026-08-12', '2026-09-11', '2026-10-10', '2026-11-09', '2026-12-08', '2027-01-07', '2027-02-06', '2027-03-08'],
    // 2026-12-23 and 2027-02-20 are skipped (kshaya) tithis, printed as "sudi 14-15"
    purnmashi: ['2026-04-02', '2026-05-01', '2026-05-31', '2026-06-29', '2026-07-29', '2026-08-28', '2026-09-26', '2026-10-26', '2026-11-24', '2026-12-23', '2027-01-22', '2027-02-20'],
  },
};

for (const [nsYear, printed] of Object.entries(PRINTED)) {
  test(`${nsYear}: computed massia/purnmashi days are exactly the printed ones`, () => {
    const { sangrands, nextChet } = engine.yearTable(Number(nsYear));
    assert.deepEqual(engine.bikrami.lunarDaysInRange(sangrands.Chet, nextChet, 30), printed.massia);
    assert.deepEqual(engine.bikrami.lunarDaysInRange(sangrands.Chet, nextChet, 15), printed.purnmashi);
  });
}

test('no lunar month is ever without its massia or purnmashi', () => {
  for (const tithi of [15, 30]) {
    const days = engine.bikrami.lunarDaysInRange('2026-03-14', '2041-03-14', tithi);
    for (let i = 1; i < days.length; i++) {
      const gap = (Date.parse(days[i]) - Date.parse(days[i - 1])) / 86400000;
      assert.ok(gap === 1 || (gap >= 28 && gap <= 31), `tithi ${tithi}: ${days[i - 1]} -> ${days[i]}`);
    }
  }
});

test('Hola Mahalla is listed for every Gregorian year, even twice in one Nanakshahi year', () => {
  const dates = [559, 560, 561, 562].flatMap(y =>
    engine.eventsForYear(y).filter(e => e.id === 'hola-mahalla').map(e => e.date));
  assert.deepEqual(dates, ['2027-03-23', '2028-03-11', '2029-03-01', '2030-03-20', '2031-03-10']);
});

test('every pinned tithi-rule event is reproduced by the computed rule', () => {
  let checked = 0;
  const failures = [];
  for (const ev of engine.catalog) {
    if (ev.rule.type !== 'tithi') continue;
    for (const [nsYear, pin] of engine.pinned) {
      const pinned = pin.events?.[ev.id];
      if (!pinned) continue;
      const table = engine.yearTable(nsYear);
      const res = engine.computeRuleDate(ev.rule, nsYear, table);
      checked++;
      const key = `${ev.id}@${nsYear}`;
      if (!res) { failures.push(`${key}: no computed date (pinned ${pinned.date})`); continue; }
      if (res.date === pinned.date) continue;
      const diff = Math.abs(Date.parse(res.date) - Date.parse(pinned.date)) / 86400000;
      if (KNOWN_1DAY.has(key) && diff === 1) continue;
      failures.push(`${key}: pinned ${pinned.date}, computed ${res.date}`);
    }
  }
  assert.ok(checked >= 120, `expected >=120 event-years, checked ${checked}`);
  assert.deepEqual(failures, []);
});

test('festival rules (pradosh Diwali, aparahna Dussehra) reproduce every pinned year', () => {
  for (const [nsYear, pin] of engine.pinned) {
    const table = engine.yearTable(nsYear);
    for (const id of ['darbar-khalsa-dussehra', 'bandi-chhor-divas']) {
      const ev = engine.catalogById.get(id);
      const res = engine.computeRuleDate(ev.rule, nsYear, table);
      assert.equal(res.date, pin.events[id].date, `${id} ${nsYear}`);
      assert.equal(ev.confidence, 'est1day', `${id} keeps the ±1-day flag for split years`);
    }
  }
});

test('Diwali pradosh rule matches independently published dates 2018-2023', () => {
  // cross-check against drik-panchang published Lakshmi-Puja dates (not pinned — corroboration)
  const KNOWN = { 550: '2018-11-07', 551: '2019-10-27', 552: '2020-11-14', 553: '2021-11-04', 554: '2022-10-24', 555: '2023-11-12' };
  const rule = engine.catalogById.get('bandi-chhor-divas').rule;
  for (const [ns, expected] of Object.entries(KNOWN)) {
    const res = engine.computeRuleDate(rule, parseInt(ns), engine.yearTable(parseInt(ns)));
    assert.equal(res.date, expected, `Diwali NS ${ns}`);
  }
});

test('adhik masa is skipped (558 events around the vadhu Jeth of 2026)', () => {
  const table = engine.yearTable(558);
  const shaheediArjan = engine.computeRuleDate(engine.catalogById.get('shaheedi-guru-arjan').rule, 558, table);
  assert.equal(shaheediArjan.date, '2026-06-18', 'Jeth sudi 4 falls in shuddha Jeth, not adhik Jeth');
  const kabir = engine.computeRuleDate(engine.catalogById.get('janam-bhagat-kabir').rule, 558, table);
  assert.equal(kabir.date, '2026-06-29', 'Jeth purnmashi falls in shuddha Jeth');
});
