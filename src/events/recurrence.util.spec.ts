import {
  computeNextRunAt,
  expandOccurrencesInRange,
  zonedWallTimeToUtc,
} from './recurrence.util.js';

describe('recurrence.util', () => {
  it('handles YEARLY recurrence across leap and non-leap years anchored on Feb 29', () => {
    const rule = {
      startDate: '2024-02-29',
      notifyTime: '08:00',
      timezone: 'Asia/Taipei',
      recurrenceType: 'YEARLY' as const,
      recurrenceInterval: 1,
    };

    // Just after 2024-02-29 08:00+08:00 (= 00:00Z)
    const next2025 = computeNextRunAt(rule, new Date('2024-02-29T00:05:00Z'));
    expect(next2025?.toISOString()).toBe('2025-02-28T00:00:00.000Z');

    // After 2027-03-01, next leap year returns to Feb 29!
    const next2028 = computeNextRunAt(rule, new Date('2027-03-01T00:00:00Z'));
    expect(next2028?.toISOString()).toBe('2028-02-29T00:00:00.000Z');
  });

  it('handles MONTHLY recurrence anchored on day 31 across shorter months', () => {
    const rule = {
      startDate: '2026-01-31',
      notifyTime: '09:30',
      timezone: 'Asia/Taipei',
      recurrenceType: 'MONTHLY' as const,
      recurrenceInterval: 1,
    };

    // 09:30+08:00 = 01:30Z
    const feb = computeNextRunAt(rule, new Date('2026-01-31T01:35:00Z'));
    expect(feb?.toISOString()).toBe('2026-02-28T01:30:00.000Z');

    const mar = computeNextRunAt(rule, new Date('2026-02-28T01:35:00Z'));
    expect(mar?.toISOString()).toBe('2026-03-31T01:30:00.000Z');
  });

  it('returns null for NONE recurrence once time has passed', () => {
    const rule = {
      startDate: '2026-12-06',
      notifyTime: '10:00',
      timezone: 'Asia/Taipei',
      recurrenceType: 'NONE' as const,
      recurrenceInterval: 1,
    };

    expect(
      computeNextRunAt(rule, new Date('2026-12-06T02:05:00Z')),
    ).toBeNull();
    expect(
      computeNextRunAt(rule, new Date('2026-12-06T02:00:00Z'), {
        inclusive: true,
      })?.toISOString(),
    ).toBe('2026-12-06T02:00:00.000Z');
  });

  it('stops when endDate is reached', () => {
    const rule = {
      startDate: '2026-12-01',
      notifyTime: '08:00',
      timezone: 'Asia/Taipei',
      recurrenceType: 'DAILY' as const,
      recurrenceInterval: 1,
      endDate: '2026-12-03',
    };

    expect(
      computeNextRunAt(rule, new Date('2026-12-03T00:05:00Z')),
    ).toBeNull();
  });

  it('expands recurring occurrences accurately within a calendar range', () => {
    const weekly = {
      startDate: '2026-12-01',
      notifyTime: '08:00',
      timezone: 'Asia/Taipei',
      recurrenceType: 'WEEKLY' as const,
      recurrenceInterval: 1,
    };
    expect(
      expandOccurrencesInRange(weekly, '2026-12-01', '2026-12-31'),
    ).toEqual([
      '2026-12-01',
      '2026-12-08',
      '2026-12-15',
      '2026-12-22',
      '2026-12-29',
    ]);

    const yearly = {
      startDate: '2024-02-29',
      notifyTime: '08:00',
      timezone: 'Asia/Taipei',
      recurrenceType: 'YEARLY' as const,
      recurrenceInterval: 1,
    };
    expect(
      expandOccurrencesInRange(yearly, '2025-02-01', '2025-02-28'),
    ).toEqual(['2025-02-28']);
  });

  it('converts Asia/Taipei wall time to UTC accurately', () => {
    const utc = zonedWallTimeToUtc(
      { year: 2026, month: 12, day: 6 },
      6,
      0,
      'Asia/Taipei',
    );
    expect(utc.toISOString()).toBe('2026-12-05T22:00:00.000Z');
  });
});
