const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { parseReminder } = require('../main/reminders/parser.cjs');

const NOW = new Date(2026, 0, 1, 13, 0, 0);

function parse(input, now = NOW) {
  return parseReminder(input, { now });
}

function isSameLocalDay(timestamp, reference = NOW) {
  const date = new Date(timestamp);
  return date.getFullYear() === reference.getFullYear()
    && date.getMonth() === reference.getMonth()
    && date.getDate() === reference.getDate();
}

test('parses bare 24-hour numeric times', () => {
  const result = parse('Call my project supervisor 14');
  assert.equal(result.ok, true);
  assert.equal(result.task, 'Call my project supervisor');
  assert.equal(new Date(result.scheduledAt).getHours(), 14);
  assert.equal(isSameLocalDay(result.scheduledAt), true);
  assert.equal(result.ambiguous, false);
});

test('parses bare 12-hour times with minute values', () => {
  const result = parse('Read AI lecture notes 6:30');
  assert.equal(result.ok, true);
  assert.equal(result.task, 'Read AI lecture notes');
  assert.equal(new Date(result.scheduledAt).getHours(), 18);
  assert.equal(new Date(result.scheduledAt).getMinutes(), 30);
});

test('uses contextual business hours for bare 1-12 values', () => {
  const result = parse('Call John 3');
  const classByOne = parse('Class by 1');

  assert.equal(result.ok, true);
  assert.equal(new Date(result.scheduledAt).getHours(), 15);
  assert.equal(result.ambiguous, false);
  assert.equal(classByOne.ok, true);
  assert.equal(classByOne.task, 'Class');
  assert.equal(new Date(classByOne.scheduledAt).getHours(), 13);
});

test('marks genuinely ambiguous bare times and offers alternatives', () => {
  const result = parse('Meeting 8');
  assert.equal(result.ok, true);
  assert.equal(result.ambiguous, true);
  assert.ok(result.candidates.length >= 2);
  const hours = new Set(result.candidates.map((candidate) => new Date(candidate.at).getHours()));
  assert.deepEqual([...hours].sort((a, b) => a - b), [8, 20]);
});

test('explicit AM and PM override inference', () => {
  const morning = parse('Meeting 8 AM');
  const afternoon = parse('Call John 3 PM');
  const withMinutes = parse('Submit assignment 10:30 AM');

  assert.equal(new Date(morning.scheduledAt).getHours(), 8);
  assert.equal(isSameLocalDay(morning.scheduledAt), false);
  assert.equal(new Date(afternoon.scheduledAt).getHours(), 15);
  assert.equal(isSameLocalDay(afternoon.scheduledAt), true);
  assert.equal(new Date(withMinutes.scheduledAt).getHours(), 10);
  assert.equal(new Date(withMinutes.scheduledAt).getMinutes(), 30);
});

test('respects 24-hour values including evening times', () => {
  const result = parse('Review project 21');
  assert.equal(new Date(result.scheduledAt).getHours(), 21);
  assert.equal(isSameLocalDay(result.scheduledAt), true);
});

test('calculates relative durations from the exact reference timestamp', () => {
  const minutes = parse('Check project in 30 minutes');
  const hours = parse('Check project in 2 hours');
  assert.equal(minutes.scheduledAt, NOW.getTime() + 30 * 60 * 1000);
  assert.equal(hours.scheduledAt, NOW.getTime() + 2 * 60 * 60 * 1000);
});

test('parses tomorrow and weekday expressions', () => {
  const tomorrow = parse('Attend departmental meeting tomorrow 10');
  const friday = parse('Pay bills Friday 9');
  const nextWeekday = parse('Complete assignment next Wednesday 16');

  assert.equal(new Date(tomorrow.scheduledAt).getHours(), 10);
  assert.equal(isSameLocalDay(tomorrow.scheduledAt), false);
  assert.equal(new Date(friday.scheduledAt).getDay(), 5);
  assert.equal(new Date(friday.scheduledAt).getHours(), 9);
  assert.equal(new Date(nextWeekday.scheduledAt).getDay(), 3);
  assert.equal(new Date(nextWeekday.scheduledAt).getHours(), 16);
});

test('parses explicit month and day dates', () => {
  const result = parse('Doctor appointment December 5 at 11');
  assert.equal(new Date(result.scheduledAt).getMonth(), 11);
  assert.equal(new Date(result.scheduledAt).getDate(), 5);
  assert.equal(new Date(result.scheduledAt).getHours(), 11);
});

test('parses morning, evening and night expressions', () => {
  const tonight = parse('Remind me to study tonight');
  const evening = parse('Call my friend this evening');
  const morning = parse('Read my notes tomorrow morning');

  assert.equal(tonight.task, 'study');
  assert.equal(new Date(tonight.scheduledAt).getHours(), 22);
  assert.equal(new Date(evening.scheduledAt).getHours(), 20);
  assert.equal(new Date(morning.scheduledAt).getHours(), 6);
  assert.equal(isSameLocalDay(morning.scheduledAt), false);
});

test('moves past times to the next plausible day', () => {
  const result = parse('Meeting 6 AM');
  assert.equal(new Date(result.scheduledAt).getHours(), 6);
  assert.equal(isSameLocalDay(result.scheduledAt), false);
});

test('parses recurrence expressions', () => {
  const daily = parse('Study every day at 8 PM');
  const weekly = parse('Review project progress every Friday at 5 PM');
  const monthly = parse('Pay rent every month at 9 AM');

  assert.equal(daily.recurrence.frequency, 'daily');
  assert.equal(daily.task, 'Study');
  assert.equal(weekly.recurrence.frequency, 'weekly');
  assert.equal(weekly.recurrence.weekday, 5);
  assert.equal(monthly.recurrence.frequency, 'monthly');
});

test('rejects missing time, missing task and invalid input', () => {
  assert.equal(parse('Do laundry').error, 'missing_time');
  assert.equal(parse('').error, 'empty_input');
  assert.equal(parse('tomorrow 10').error, 'missing_task');
  assert.equal(parse('a'.repeat(501)).error, 'input_too_long');
});

test('uses the system local timezone for wall-clock values', () => {
  const parserPath = path.resolve(__dirname, '..', 'main', 'reminders', 'parser.cjs');
  const script = `
    const { parseReminder } = require(${JSON.stringify(parserPath)});
    const result = parseReminder('Meeting 14', { now: new Date(2026, 0, 1, 13, 0, 0) });
    process.stdout.write(String(new Date(result.scheduledAt).getHours()));
  `;

  for (const timezone of ['UTC', 'Africa/Lagos', 'America/New_York']) {
    const output = execFileSync(process.execPath, ['-e', script], {
      env: { ...process.env, TZ: timezone },
      encoding: 'utf8',
    });
    assert.equal(output, '14', `timezone ${timezone}`);
  }
});
