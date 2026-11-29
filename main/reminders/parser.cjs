const chrono = require('chrono-node');

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const BUSINESS_WORDS = [
  'meeting', 'appointment', 'doctor', 'call', 'interview', 'work', 'class', 'lecture',
  'submit', 'submission', 'report', 'assignment', 'study', 'revision', 'review', 'pay',
  'payment', 'bill', 'bills', 'subscription', 'office', 'supervisor', 'project',
];
const EVENING_WORDS = ['dinner', 'party', 'movie', 'film', 'gym', 'workout', 'drinks', 'hangout', 'concert'];
const MORNING_WORDS = ['breakfast', 'morning', 'exercise', 'jog', 'walk'];
const PERIOD_WORDS = /\b(tonight|this\s+(morning|afternoon|evening)|tomorrow\s+(morning|afternoon|evening|night)|morning|afternoon|evening|night)\b/i;

function normalizeInput(input) {
  return String(input || '').replace(/\s+/g, ' ').trim();
}

function rangesOverlap(a, b) {
  return a.start < b.end && b.start < a.end;
}

function mergeRanges(ranges) {
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
  const merged = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
      last.source = `${last.source}|${range.source}`;
    } else {
      merged.push({ start: range.start, end: range.end, source: range.source });
    }
  }
  return merged;
}

function removeRanges(input, ranges) {
  let result = input;
  const merged = mergeRanges(ranges);
  for (let index = merged.length - 1; index >= 0; index -= 1) {
    const range = merged[index];
    result = `${result.slice(0, range.start)} ${result.slice(range.end)}`;
  }
  return result;
}

function cleanTask(input) {
  return normalizeInput(
    input
      .replace(/\b(?:at|on|by|around|for)\s*$/i, '')
      .replace(/^[,\s]+|[,\s]+$/g, '')
      .replace(/\s+(?:at|on)\s+/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .replace(/[.!?]+$/, '')
  );
}

function findRecurrence(input) {
  const patterns = [
    { frequency: 'daily', regex: /\b(?:every\s+(?:single\s+)?day|daily|every\s+morning|every\s+evening|every\s+night)\b/gi },
    { frequency: 'weekly', regex: /\b(?:every\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|every\s+week|weekly)\b/gi },
    { frequency: 'monthly', regex: /\b(?:every\s+month|monthly)\b/gi },
  ];

  for (const pattern of patterns) {
    const match = pattern.regex.exec(input);
    if (match) {
      return {
        frequency: pattern.frequency,
        period: /\bmorning\b/i.test(match[0]) ? 'morning' : /\bevening\b/i.test(match[0]) ? 'evening' : /\bnight\b/i.test(match[0]) ? 'night' : null,
        range: { start: match.index, end: match.index + match[0].length, source: 'recurrence' },
      };
    }
  }
  return null;
}

function safeChronoParse(input, now) {
  try {
    return chrono.parse(input, now, { forwardDate: true });
  } catch {
    return [];
  }
}

function resultRange(result) {
  return { start: result.index, end: result.index + result.text.length, source: 'chrono' };
}

function isDurationResult(result) {
  return /\b(?:in|for|after)\s+\d+\s+(?:minute|hour|day|week)s?\b/i.test(result.text);
}

function resultScore(result) {
  const known = result.start.knownValues || {};
  let score = 0;
  if (known.hour !== undefined) score += 5;
  if (known.meridiem !== undefined) score += 4;
  if (known.day !== undefined || known.weekday !== undefined || known.month !== undefined) score += 3;
  if (PERIOD_WORDS.test(result.text)) score += 3;
  if (isDurationResult(result)) score -= 6;
  return score;
}

function pickPrimaryResult(results) {
  if (!results.length) return null;
  return results.reduce((best, result) => {
    const bestScore = resultScore(best);
    const score = resultScore(result);
    if (score > bestScore) return result;
    if (score === bestScore && result.index < best.index) return result;
    return best;
  });
}

function findMeridiemMatches(input) {
  const regex = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?\b/gi;
  const matches = [];
  let match = regex.exec(input);
  while (match) {
    const hour12 = Number(match[1]);
    const minute = match[2] ? Number(match[2]) : 0;
    const isPm = match[3].toLowerCase() === 'p';
    if (hour12 >= 1 && hour12 <= 12 && minute <= 59) {
      const hour24 = hour12 === 12 ? (isPm ? 12 : 0) : (isPm ? hour12 + 12 : hour12);
      matches.push({
        hour: hour24,
        minute,
        explicitMeridiem: true,
        range: { start: match.index, end: match.index + match[0].length, source: 'meridiem' },
      });
    }
    match = regex.exec(input);
  }
  return matches;
}

const DURATION_UNITS = {
  minute: 60 * 1000,
  hour: 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
};

function findDurationMatches(input) {
  const regex = /\b(?:in|after|for)\s+(\d{1,3})\s+(minute|hour|day|week)s?\b/gi;
  const matches = [];
  let match = regex.exec(input);
  while (match) {
    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();
    const durationMs = amount * DURATION_UNITS[unit];
    if (amount > 0 && Number.isFinite(durationMs)) {
      matches.push({
        amount,
        unit,
        durationMs,
        range: { start: match.index, end: match.index + match[0].length, source: 'duration' },
      });
    }
    match = regex.exec(input);
  }
  return matches;
}

function findBareTimeMatches(input, blockedRanges) {
  const regex = /\b(\d{1,2})(?::(\d{2}))?\b/g;
  const matches = [];
  let match = regex.exec(input);
  while (match) {
    const range = { start: match.index, end: match.index + match[0].length, source: 'bare-time' };
    if (!blockedRanges.some((blocked) => rangesOverlap(range, blocked))) {
      const hour = Number(match[1]);
      const minute = match[2] ? Number(match[2]) : 0;
      if (hour <= 23 && minute <= 59) {
        matches.push({ hour, minute, range });
      }
    }
    match = regex.exec(input);
  }
  return matches;
}

function getPeriod(text) {
  if (!text) return null;
  if (/\b(tonight|night)\b/i.test(text)) return 'night';
  if (/\bevening\b/i.test(text)) return 'evening';
  if (/\bafternoon\b/i.test(text)) return 'afternoon';
  if (/\bmorning\b/i.test(text)) return 'morning';
  return null;
}

function hasBusinessWord(task) {
  return BUSINESS_WORDS.some((word) => new RegExp(`\\b${word}\\b`, 'i').test(task));
}

function hasEveningWord(task) {
  return EVENING_WORDS.some((word) => new RegExp(`\\b${word}\\b`, 'i').test(task));
}

function hasMorningWord(task) {
  return MORNING_WORDS.some((word) => new RegExp(`\\b${word}\\b`, 'i').test(task));
}

function atOnDate(baseDate, hour, minute) {
  const date = new Date(baseDate.getTime());
  date.setHours(hour, minute, 0, 0);
  return date.getTime();
}

function dateContextFromResult(result, now) {
  const known = result?.start?.knownValues || {};
  const text = result?.text || '';
  const explicitDate = known.day !== undefined || known.weekday !== undefined || known.month !== undefined || /\b(today|tomorrow|tonight|next|this)\b/i.test(text);
  return {
    baseDate: explicitDate && result.start.date() ? new Date(result.start.date()) : new Date(now.getTime()),
    explicitDate,
    period: getPeriod(text),
    weekday: known.weekday,
    sourceText: text,
  };
}

function hourTo24(hour, period) {
  if (period === 'morning') return hour === 12 ? 12 : hour;
  if (period === 'afternoon') return hour === 12 ? 12 : (hour < 8 ? hour + 12 : hour);
  if (period === 'evening') return hour === 12 ? 20 : (hour < 8 ? hour + 12 : hour);
  if (period === 'night') return hour === 12 ? 0 : (hour < 8 ? hour + 12 : hour);
  return hour;
}

function scoreCandidate(candidate, now, task) {
  const hour = candidate.hour;
  let score = 0;
  if (hour >= 8 && hour <= 11) score += 3;
  else if (hour >= 13 && hour <= 17) score += 3;
  else if (hour >= 18 && hour <= 21) score += 2;
  else if (hour === 12 || hour === 7) score += 1;

  const hoursAway = (candidate.at - now.getTime()) / (60 * 60 * 1000);
  if (hoursAway >= 0 && hoursAway <= 3) score += 3;
  else if (hoursAway >= 0 && hoursAway <= 8) score += 2;
  else if (hoursAway >= 0 && hoursAway <= 14) score += 1;

  if (candidate.isToday) score += 1;
  if (hasBusinessWord(task) && hour >= 8 && hour <= 17) score += 2;
  if (hasEveningWord(task) && hour >= 17) score += 2;
  if (hasMorningWord(task) && hour < 12) score += 2;
  if (candidate.period === 'morning' && hour < 12) score += 3;
  if (candidate.period === 'afternoon' && hour >= 12 && hour < 18) score += 3;
  if (candidate.period === 'evening' && hour >= 17) score += 3;
  if (candidate.period === 'night' && (hour >= 21 || hour < 5)) score += 3;
  return score;
}

function formatCandidate(at) {
  const date = new Date(at);
  const prefix = date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return `${prefix} · ${time}`;
}

function makeCandidate(at, hour, minute, context, period = null) {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfTomorrow = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);
  const isToday = at >= startOfToday.getTime() && at < startOfTomorrow.getTime();
  return {
    at,
    hour,
    minute,
    atText: formatCandidate(at),
    confidence: 0,
    source: context.sourceText || 'bare-time',
    period,
    isToday,
    explicitDate: Boolean(context.explicitDate),
  };
}

function buildSingleCandidate(hour, minute, context, now, period = null, explicitMeridiem = false) {
  let at = atOnDate(context.baseDate, hour, minute);
  if (at <= now.getTime()) {
    const next = new Date(context.baseDate.getTime());
    next.setDate(next.getDate() + 1);
    at = atOnDate(next, hour, minute);
  }
  const candidate = makeCandidate(at, hour, minute, context, period);
  candidate.confidence = explicitMeridiem ? 1 : 0.95;
  return [candidate];
}

function buildBareCandidates(hour, minute, context, now, task) {
  const candidates = [];
  const dates = context.explicitDate ? [context.baseDate] : [new Date(now.getTime()), new Date(now.getTime() + 24 * 60 * 60 * 1000)];

  if (hour >= 13 && hour <= 23) {
    for (const date of dates) {
      const at = atOnDate(date, hour, minute);
      if (at > now.getTime()) candidates.push(makeCandidate(at, hour, minute, context, context.period));
    }
    if (!candidates.length) {
      const next = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      candidates.push(makeCandidate(atOnDate(next, hour, minute), hour, minute, context, context.period));
    }
    candidates.forEach((candidate) => { candidate.confidence = 0.95; });
    return candidates;
  }

  if (hour === 0) {
    const next = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const candidate = makeCandidate(atOnDate(next, 0, minute), 0, minute, context, context.period || 'night');
    candidate.confidence = 0.9;
    return [candidate];
  }

  if (context.period) {
    const adjusted = hourTo24(hour, context.period);
    candidates.push(...buildSingleCandidate(adjusted, minute, context, now, context.period, false));
    candidates.forEach((candidate) => { candidate.confidence = 0.9; });
    return candidates;
  }

  for (const date of dates) {
    for (const hour24 of [hour, hour + 12]) {
      if (hour24 > 23) continue;
      const at = atOnDate(date, hour24, minute);
      if (at <= now.getTime()) continue;
      const candidate = makeCandidate(at, hour24, minute, context, null);
      candidate.score = scoreCandidate(candidate, now, task);
      candidates.push(candidate);
    }
  }

  if (!candidates.length) {
    const next = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const candidate = makeCandidate(atOnDate(next, hour, minute), hour, minute, context, null);
    candidate.score = scoreCandidate(candidate, now, task);
    candidates.push(candidate);
  }

  candidates.sort((a, b) => (b.score || 0) - (a.score || 0) || a.at - b.at);
  const top = candidates[0];
  const second = candidates[1];
  const clearWinner = !second || (top.score || 0) - (second.score || 0) >= 2;
  candidates.forEach((candidate, index) => {
    candidate.confidence = index === 0 ? (clearWinner ? 0.88 : 0.55) : 0.45;
  });
  return candidates;
}

function analyzeTime(input, now, taskHint) {
  const chronoResults = safeChronoParse(input, now);
  const chronoRanges = chronoResults.map(resultRange);
  const meridiemMatches = findMeridiemMatches(input);
  const durationMatches = findDurationMatches(input);
  const blockedForBare = [...chronoRanges, ...meridiemMatches.map((match) => match.range), ...durationMatches.map((match) => match.range)];
  const bareMatches = findBareTimeMatches(input, blockedForBare);
  const primaryResult = pickPrimaryResult(chronoResults);
  const primaryContext = primaryResult ? dateContextFromResult(primaryResult, now) : null;
  const primaryKnown = primaryResult?.start?.knownValues || {};
  const primaryText = primaryResult?.text || '';
  const ranges = [...chronoRanges];

  if (meridiemMatches.length) {
    const match = meridiemMatches[0];
    ranges.push(match.range);
    const overlapping = chronoResults.find((result) => rangesOverlap(resultRange(result), match.range));
    const context = overlapping ? dateContextFromResult(overlapping, now) : primaryContext || { baseDate: new Date(now.getTime()), explicitDate: false, period: null, sourceText: match.range.source };
    return {
      kind: 'explicit',
      candidates: buildSingleCandidate(match.hour, match.minute, context, now, context.period, true),
      ranges,
    };
  }

  const nonDurationResults = chronoResults.filter((result) => !isDurationResult(result));
  const periodOnlyResult = nonDurationResults.find((result) => {
    const known = result.start.knownValues || {};
    return known.hour === undefined && PERIOD_WORDS.test(result.text);
  });

  if (periodOnlyResult && !bareMatches.length) {
    const at = periodOnlyResult.start.date().getTime();
    const context = dateContextFromResult(periodOnlyResult, now);
    const hour = new Date(at).getHours();
    const minute = new Date(at).getMinutes();
    const candidate = makeCandidate(at, hour, minute, context, context.period);
    candidate.confidence = 0.92;
    return { kind: 'period', candidates: [candidate], ranges };
  }

  if (primaryResult && !isDurationResult(primaryResult) && primaryKnown.hour !== undefined) {
    const hour = Number(primaryKnown.hour);
    const minute = primaryKnown.minute === undefined ? 0 : Number(primaryKnown.minute);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      const explicitMeridiem = primaryKnown.meridiem !== undefined && /\b(?:am|pm|a\.m\.|p\.m\.)\b/i.test(primaryText);
      if (explicitMeridiem) {
        return {
          kind: 'explicit',
          candidates: buildSingleCandidate(hour, minute, primaryContext, now, primaryContext.period, true),
          ranges,
        };
      }
      return {
        kind: 'bare',
        candidates: buildBareCandidates(hour, minute, primaryContext, now, taskHint),
        ranges,
      };
    }
  }

  const usableDuration = nonDurationResults.length ? null : durationMatches[0] || (primaryResult && isDurationResult(primaryResult) ? { durationMs: null } : null);
  if (usableDuration) {
    let at;
    if (usableDuration.durationMs) {
      at = now.getTime() + usableDuration.durationMs;
    } else {
      at = primaryResult.start.date().getTime();
    }
    const date = new Date(at);
    const candidate = makeCandidate(at, date.getHours(), date.getMinutes(), { sourceText: primaryText || 'duration', explicitDate: false }, null);
    candidate.confidence = 0.95;
    const durationRange = usableDuration.range || resultRange(primaryResult);
    return { kind: 'duration', candidates: [candidate], ranges: [...ranges, durationRange] };
  }

  if (bareMatches.length) {
    const match = bareMatches[0];
    const context = primaryContext || { baseDate: new Date(now.getTime()), explicitDate: false, period: null, sourceText: input };
    ranges.push(match.range);
    return {
      kind: 'bare',
      candidates: buildBareCandidates(match.hour, match.minute, context, now, taskHint),
      ranges,
    };
  }

  if (periodOnlyResult) {
    const at = periodOnlyResult.start.date().getTime();
    const context = dateContextFromResult(periodOnlyResult, now);
    const date = new Date(at);
    const candidate = makeCandidate(at, date.getHours(), date.getMinutes(), context, context.period);
    candidate.confidence = 0.92;
    return { kind: 'period', candidates: [candidate], ranges };
  }

  return { kind: 'none', candidates: [], ranges };
}

function parseReminder(input, options = {}) {
  const now = options.now instanceof Date ? new Date(options.now.getTime()) : new Date();
  const original = normalizeInput(input);
  if (!original) return { ok: false, error: 'empty_input' };
  if (original.length > 500) return { ok: false, error: 'input_too_long' };

  let working = original.replace(/^(?:please\s+|hey\s+)?remind\s+me\s+(?:to\s+)?/i, '').trim();
  if (!working) return { ok: false, error: 'missing_task' };

  const recurrence = findRecurrence(working);
  const recurrenceRange = recurrence ? [recurrence.range] : [];
  const taskHint = removeRanges(working, recurrenceRange);
  const analysis = analyzeTime(working, now, taskHint);
  if (!analysis.candidates.length) return { ok: false, error: 'missing_time' };

  const allRanges = [...analysis.ranges, ...recurrenceRange];
  const task = cleanTask(removeRanges(working, allRanges));
  if (!task) return { ok: false, error: 'missing_task' };

  const candidates = analysis.candidates
    .filter((candidate) => Number.isFinite(candidate.at))
    .sort((a, b) => (b.confidence || 0) - (a.confidence || 0) || a.at - b.at);
  if (!candidates.length) return { ok: false, error: 'invalid_time' };

  const recurringMeta = recurrence ? {
    frequency: recurrence.frequency,
    weekday: primaryWeekday(analysis, working, now),
    period: recurrence.period,
  } : null;

  return {
    ok: true,
    task,
    scheduledAt: candidates[0].at,
    candidates: candidates.slice(0, 3).map((candidate) => ({
      at: candidate.at,
      atText: candidate.atText,
      confidence: candidate.confidence,
    })),
    ambiguous: candidates.length > 1 && candidates[0].confidence < 0.7,
    recurrence: recurringMeta,
    interpretation: analysis.kind,
  };
}

function primaryWeekday(analysis, input, now) {
  const results = safeChronoParse(input, now);
  const result = pickPrimaryResult(results);
  const weekday = result?.start?.knownValues?.weekday;
  return weekday === undefined ? null : Number(weekday);
}

function advanceOccurrence(currentAt, recurrence) {
  const date = new Date(currentAt);
  if (!Number.isFinite(date.getTime())) return null;

  if (recurrence.frequency === 'daily') {
    date.setDate(date.getDate() + 1);
  } else if (recurrence.frequency === 'weekly') {
    const targetWeekday = Number.isInteger(recurrence.weekday) ? recurrence.weekday : date.getDay();
    date.setDate(date.getDate() + 1);
    while (date.getDay() !== targetWeekday) date.setDate(date.getDate() + 1);
  } else if (recurrence.frequency === 'monthly') {
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + 1);
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
  } else {
    return null;
  }
  return date.getTime();
}

function nextOccurrence(currentAt, recurrence, now = new Date()) {
  if (!recurrence || !recurrence.frequency) return null;
  let candidate = advanceOccurrence(currentAt, recurrence);
  let guard = 0;
  while (candidate !== null && candidate <= now.getTime() && guard < 10000) {
    candidate = advanceOccurrence(candidate, recurrence);
    guard += 1;
  }
  return candidate !== null && candidate > now.getTime() ? candidate : null;
}

module.exports = {
  parseReminder,
  nextOccurrence,
  findDurationMatches,
  getPeriod,
};
