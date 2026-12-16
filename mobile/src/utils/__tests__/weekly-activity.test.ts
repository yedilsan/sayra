import type { ProgressSession } from '@/types';
import { bucketSessionsByWeekday, formatPracticeTime } from '@/utils/weekly-activity';

function sessionAt(iso: string): ProgressSession {
  return { occurredAt: iso } as ProgressSession;
}

describe('bucketSessionsByWeekday', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    // Wednesday 16 Dec 2026, midday local time.
    jest.setSystemTime(new Date(2026, 11, 16, 12, 0, 0));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('labels the last seven days with today last', () => {
    const buckets = bucketSessionsByWeekday([]);
    expect(buckets.map((bucket) => bucket.label)).toEqual(['T', 'F', 'S', 'S', 'M', 'T', 'W']);
    expect(buckets.every((bucket) => bucket.count === 0)).toBe(true);
  });

  it('counts sessions on their day and drops older or future ones', () => {
    const buckets = bucketSessionsByWeekday([
      sessionAt(new Date(2026, 11, 16, 8, 0).toISOString()),
      sessionAt(new Date(2026, 11, 16, 23, 30).toISOString()),
      sessionAt(new Date(2026, 11, 10, 9, 0).toISOString()),
      sessionAt(new Date(2026, 11, 9, 9, 0).toISOString()),
      sessionAt(new Date(2026, 11, 17, 9, 0).toISOString()),
    ]);
    expect(buckets.map((bucket) => bucket.count)).toEqual([1, 0, 0, 0, 0, 0, 2]);
  });
});

describe('formatPracticeTime', () => {
  it('shows minutes, and hours once there is at least one', () => {
    expect(formatPracticeTime(0)).toBe('0m');
    expect(formatPracticeTime(59)).toBe('0m');
    expect(formatPracticeTime(25 * 60)).toBe('25m');
    expect(formatPracticeTime(3600 + 5 * 60)).toBe('1h 5m');
  });
});
