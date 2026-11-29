const { randomUUID } = require('crypto');

const STATUSES = ['pending', 'completed', 'dismissed'];
const FREQUENCIES = ['daily', 'weekly', 'monthly'];
const MAX_TASK_LENGTH = 500;
const MAX_METADATA_LENGTH = 4000;
const MAX_TIMESTAMP = 8640000000000000;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isTimestamp(value) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value < MAX_TIMESTAMP;
}

function validateId(id) {
  return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

function validateTask(task) {
  if (typeof task !== 'string') return null;
  const trimmed = task.replace(/\s+/g, ' ').trim();
  if (!trimmed || trimmed.length > MAX_TASK_LENGTH) return null;
  return trimmed;
}

function normalizeMetadata(metadata) {
  if (metadata === undefined || metadata === null) return '{}';
  if (typeof metadata === 'string') {
    if (metadata.length > MAX_METADATA_LENGTH) return null;
    try {
      const parsed = JSON.parse(metadata);
      if (!isPlainObject(parsed)) return null;
      return JSON.stringify(parsed);
    } catch {
      return null;
    }
  }
  if (!isPlainObject(metadata)) return null;
  try {
    const serialized = JSON.stringify(metadata);
    return serialized.length <= MAX_METADATA_LENGTH ? serialized : null;
  } catch {
    return null;
  }
}

function normalizeRecurrence(recurrence) {
  if (recurrence === undefined || recurrence === null) return undefined;
  if (!isPlainObject(recurrence) || !FREQUENCIES.includes(recurrence.frequency)) return null;
  const weekday = recurrence.weekday === undefined || recurrence.weekday === null
    ? null
    : Number(recurrence.weekday);
  if (weekday !== null && (!Number.isInteger(weekday) || weekday < 0 || weekday > 6)) return null;
  return {
    frequency: recurrence.frequency,
    weekday,
    period: typeof recurrence.period === 'string' && recurrence.period.length <= 24 ? recurrence.period : null,
  };
}

function normalizeCreatePayload(payload) {
  if (!isPlainObject(payload)) throw new Error('invalid_payload');
  const task = validateTask(payload.task);
  if (!task) throw new Error('invalid_task');
  if (!isTimestamp(payload.scheduledAt)) throw new Error('invalid_scheduled_at');
  const metadata = normalizeMetadata(payload.metadata);
  if (metadata === null) throw new Error('invalid_metadata');
  const recurrence = normalizeRecurrence(payload.recurrence);
  if (recurrence === null) throw new Error('invalid_recurrence');
  return {
    id: randomUUID(),
    task,
    scheduledAt: payload.scheduledAt,
    createdAt: isTimestamp(payload.createdAt) ? payload.createdAt : Date.now(),
    status: 'pending',
    snoozedAt: null,
    lastNotifiedAt: null,
    completedAt: null,
    metadata,
    recurrence: recurrence || null,
  };
}

function normalizePatch(patch) {
  if (!isPlainObject(patch)) throw new Error('invalid_payload');
  const result = {};
  if (patch.task !== undefined) {
    const task = validateTask(patch.task);
    if (!task) throw new Error('invalid_task');
    result.task = task;
  }
  if (patch.scheduledAt !== undefined) {
    if (!isTimestamp(patch.scheduledAt)) throw new Error('invalid_scheduled_at');
    result.scheduledAt = patch.scheduledAt;
  }
  if (patch.metadata !== undefined) {
    const metadata = normalizeMetadata(patch.metadata);
    if (metadata === null) throw new Error('invalid_metadata');
    result.metadata = metadata;
  }
  if (patch.recurrence !== undefined) {
    const recurrence = normalizeRecurrence(patch.recurrence);
    if (recurrence === null) throw new Error('invalid_recurrence');
    result.recurrence = recurrence || null;
  }
  return result;
}

function validateStoredReminder(row) {
  if (!row || typeof row !== 'object') return false;
  return validateId(row.id)
    && Boolean(validateTask(row.task))
    && isTimestamp(row.scheduled_at)
    && isTimestamp(row.created_at)
    && STATUSES.includes(row.status)
    && (row.snoozed_at === null || isTimestamp(row.snoozed_at))
    && (row.last_notified_at === null || isTimestamp(row.last_notified_at))
    && (row.completed_at === null || isTimestamp(row.completed_at))
    && typeof row.metadata === 'string'
    && normalizeMetadata(row.metadata) !== null
    && (row.recurrence === null || FREQUENCIES.includes(row.recurrence));
}

function assertValidSender(event, expectedWebContents) {
  return Boolean(event && expectedWebContents && event.sender === expectedWebContents);
}

module.exports = {
  STATUSES,
  FREQUENCIES,
  MAX_TASK_LENGTH,
  isPlainObject,
  isTimestamp,
  validateId,
  validateTask,
  normalizeMetadata,
  normalizeRecurrence,
  normalizeCreatePayload,
  normalizePatch,
  validateStoredReminder,
  assertValidSender,
};
