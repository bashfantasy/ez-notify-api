export type RecurrenceKind = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface RecurrenceRule {
  startDate: string; // YYYY-MM-DD
  notifyTime: string; // HH:mm
  timezone: string; // IANA timezone, e.g., Asia/Taipei
  recurrenceType: RecurrenceKind;
  recurrenceInterval: number;
  endDate?: string | null; // YYYY-MM-DD
}

interface Ymd {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export function parseYmd(dateStr: string): Ymd {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) {
    throw new Error(`Invalid date format (expected YYYY-MM-DD): ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const maxDay = daysInMonth(year, month);
  if (month < 1 || month > 12 || day < 1 || day > maxDay) {
    throw new Error(`Invalid calendar date: ${dateStr}`);
  }
  return { year, month, day };
}

export function formatYmd(ymd: Ymd): string {
  const y = String(ymd.year).padStart(4, '0');
  const m = String(ymd.month).padStart(2, '0');
  const d = String(ymd.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseHm(timeStr: string): { hour: number; minute: number } {
  const match = /^(\d{2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) {
    throw new Error(`Invalid time format (expected HH:mm): ${timeStr}`);
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    throw new Error(`Invalid time value: ${timeStr}`);
  }
  return { hour, minute };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function compareYmd(a: Ymd, b: Ymd): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

function addDaysYmd(ymd: Ymd, days: number): Ymd {
  const d = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day + days));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function addMonthsAnchored(anchor: Ymd, monthsToAdd: number): Ymd {
  const totalMonths = anchor.year * 12 + (anchor.month - 1) + monthsToAdd;
  const year = Math.floor(totalMonths / 12);
  const month = (totalMonths % 12) + 1;
  const day = Math.min(anchor.day, daysInMonth(year, month));
  return { year, month, day };
}

function addYearsAnchored(anchor: Ymd, yearsToAdd: number): Ymd {
  const year = anchor.year + yearsToAdd;
  const month = anchor.month;
  const day = Math.min(anchor.day, daysInMonth(year, month));
  return { year, month, day };
}

/**
 * Convert a wall-clock local date + time in an IANA timezone to a UTC Date.
 */
export function zonedWallTimeToUtc(
  ymd: Ymd,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const utcGuess = Date.UTC(ymd.year, ymd.month - 1, ymd.day, hour, minute, 0, 0);
  const tzOffsetMs = getTimeZoneOffsetMs(new Date(utcGuess), timeZone);
  let candidate = utcGuess - tzOffsetMs;
  // Re-evaluate once to handle DST boundaries cleanly
  const refinedOffsetMs = getTimeZoneOffsetMs(new Date(candidate), timeZone);
  if (refinedOffsetMs !== tzOffsetMs) {
    candidate = utcGuess - refinedOffsetMs;
  }
  return new Date(candidate);
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const getPart = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? '0');

  let h = getPart('hour');
  if (h === 24) h = 0;

  const asUtc = Date.UTC(
    getPart('year'),
    getPart('month') - 1,
    getPart('day'),
    h,
    getPart('minute'),
    getPart('second'),
  );
  return asUtc - date.getTime();
}

function getOccurrenceAtStep(
  anchor: Ymd,
  recurrenceType: RecurrenceKind,
  interval: number,
  step: number,
): Ymd {
  if (step === 0) return anchor;
  switch (recurrenceType) {
    case 'DAILY':
      return addDaysYmd(anchor, step * interval);
    case 'WEEKLY':
      return addDaysYmd(anchor, step * interval * 7);
    case 'MONTHLY':
      return addMonthsAnchored(anchor, step * interval);
    case 'YEARLY':
      return addYearsAnchored(anchor, step * interval);
    case 'NONE':
    default:
      return anchor;
  }
}

/**
 * Compute the next UTC run timestamp strictly after `afterUtc`
 * (or >= `afterUtc` when `inclusive` is true, used when creating/editing an event).
 */
export function computeNextRunAt(
  rule: RecurrenceRule,
  afterUtc: Date,
  options?: { inclusive?: boolean },
): Date | null {
  const anchor = parseYmd(rule.startDate);
  const { hour, minute } = parseHm(rule.notifyTime);
  const tz = rule.timezone || 'Asia/Taipei';
  const interval = Math.max(1, rule.recurrenceInterval || 1);
  const endYmd = rule.endDate ? parseYmd(rule.endDate) : null;
  const inclusive = options?.inclusive ?? false;

  const isEligible = (candidateUtc: Date) =>
    inclusive
      ? candidateUtc.getTime() >= afterUtc.getTime()
      : candidateUtc.getTime() > afterUtc.getTime();

  if (rule.recurrenceType === 'NONE') {
    if (endYmd && compareYmd(anchor, endYmd) > 0) {
      return null;
    }
    const candidate = zonedWallTimeToUtc(anchor, hour, minute, tz);
    return isEligible(candidate) ? candidate : null;
  }

  // Fast-forward step estimate for performance across long spans
  let step = 0;
  const firstCandidate = zonedWallTimeToUtc(anchor, hour, minute, tz);
  if (!isEligible(firstCandidate)) {
    const diffMs = afterUtc.getTime() - firstCandidate.getTime();
    if (rule.recurrenceType === 'DAILY') {
      step = Math.max(0, Math.floor(diffMs / (86_400_000 * interval)) - 1);
    } else if (rule.recurrenceType === 'WEEKLY') {
      step = Math.max(0, Math.floor(diffMs / (7 * 86_400_000 * interval)) - 1);
    } else if (rule.recurrenceType === 'MONTHLY') {
      step = Math.max(0, Math.floor(diffMs / (31 * 86_400_000 * interval)) - 1);
    } else if (rule.recurrenceType === 'YEARLY') {
      step = Math.max(0, Math.floor(diffMs / (366 * 86_400_000 * interval)) - 1);
    }
  }

  const MAX_ITERATIONS = 5000;
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const ymd = getOccurrenceAtStep(anchor, rule.recurrenceType, interval, step);
    if (endYmd && compareYmd(ymd, endYmd) > 0) {
      return null;
    }
    const candidate = zonedWallTimeToUtc(ymd, hour, minute, tz);
    if (isEligible(candidate)) {
      return candidate;
    }
    step++;
  }

  return null;
}

/**
 * Expand all occurrence dates (YYYY-MM-DD) for an event falling within [fromDate, toDate].
 */
export function expandOccurrencesInRange(
  rule: RecurrenceRule,
  fromDate: string,
  toDate: string,
): string[] {
  const fromYmd = parseYmd(fromDate);
  const toYmd = parseYmd(toDate);
  if (compareYmd(fromYmd, toYmd) > 0) {
    return [];
  }

  const anchor = parseYmd(rule.startDate);
  const endYmd = rule.endDate ? parseYmd(rule.endDate) : null;
  const effectiveEnd =
    endYmd && compareYmd(endYmd, toYmd) < 0 ? endYmd : toYmd;

  if (compareYmd(anchor, effectiveEnd) > 0) {
    return [];
  }

  if (rule.recurrenceType === 'NONE') {
    if (
      compareYmd(anchor, fromYmd) >= 0 &&
      compareYmd(anchor, effectiveEnd) <= 0
    ) {
      return [formatYmd(anchor)];
    }
    return [];
  }

  const interval = Math.max(1, rule.recurrenceInterval || 1);
  const results: string[] = [];

  // Jump close to fromYmd
  let step = 0;
  const approxDaysDiff = Math.floor(
    (Date.UTC(fromYmd.year, fromYmd.month - 1, fromYmd.day) -
      Date.UTC(anchor.year, anchor.month - 1, anchor.day)) /
      86_400_000,
  );
  if (approxDaysDiff > 0) {
    if (rule.recurrenceType === 'DAILY') {
      step = Math.max(0, Math.floor(approxDaysDiff / interval) - 1);
    } else if (rule.recurrenceType === 'WEEKLY') {
      step = Math.max(0, Math.floor(approxDaysDiff / (7 * interval)) - 1);
    } else if (rule.recurrenceType === 'MONTHLY') {
      step = Math.max(0, Math.floor(approxDaysDiff / (31 * interval)) - 1);
    } else if (rule.recurrenceType === 'YEARLY') {
      step = Math.max(0, Math.floor(approxDaysDiff / (366 * interval)) - 1);
    }
  }

  const MAX_RESULTS = 400;
  for (let i = 0; i < 5000 && results.length < MAX_RESULTS; i++) {
    const ymd = getOccurrenceAtStep(anchor, rule.recurrenceType, interval, step);
    if (compareYmd(ymd, effectiveEnd) > 0) {
      break;
    }
    if (compareYmd(ymd, fromYmd) >= 0) {
      results.push(formatYmd(ymd));
    }
    step++;
  }

  return results;
}
