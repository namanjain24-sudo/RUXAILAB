import {
  formatDateLong,
  formatDateTime,
  formatDate,
  formatTime,
  toSortableTimestamp,
  toLocalDayKey,
} from '@/shared/utils/dateUtils'

describe('dateUtils', () => {
  const testDate = new Date(2026, 10, 20, 14, 30, 0) // 20 Nov 2026 14:30

  describe('formatDateLong', () => {
    it('formats a Date object correctly', () => {
      const result = formatDateLong(testDate, 'en')
      expect(result).toContain('2026')
      expect(result).toContain('November')
    })

    it('normalizes locale with underscores', () => {
      const result = formatDateLong(testDate, 'pt_BR')
      expect(result).not.toBe('-')
    })

    it('handles plain serialized Firestore timestamp object', () => {
      const plainTimestamp = {
        seconds: Math.floor(testDate.getTime() / 1000),
        nanoseconds: 0,
      }
      const result = formatDateLong(plainTimestamp, 'en')
      expect(result).not.toBe('-')
      expect(result).toContain('2026')
    })

    it('returns fallback for invalid or null input', () => {
      expect(formatDateLong(null)).toBe('-')
      expect(formatDateLong('invalid-date')).toBe('-')
      expect(formatDateLong({})).toBe('-')
    })
  })

  describe('formatDateTime', () => {
    it('formats date and time correctly', () => {
      const result = formatDateTime(testDate, 'en')
      expect(result).toContain('2026')
      expect(result).not.toBe('-')
    })

    it('safely normalizes locale with underscores (e.g. pt_BR) without throwing RangeError', () => {
      // In V8, toLocaleString('pt_BR') throws RangeError unless normalized to 'pt-BR'
      const result = formatDateTime(testDate, 'pt_BR')
      expect(result).not.toBe('-')
    })

    it('formats plain serialized Firestore timestamp { seconds } without returning fallback', () => {
      const plainTimestamp = {
        seconds: Math.floor(testDate.getTime() / 1000),
        nanoseconds: 0,
      }
      const result = formatDateTime(plainTimestamp, 'en')
      expect(result).not.toBe('-')
      expect(result).toContain('2026')
    })

    it('formats admin SDK timestamp { _seconds }', () => {
      const adminTimestamp = {
        _seconds: Math.floor(testDate.getTime() / 1000),
        _nanoseconds: 0,
      }
      const result = formatDateTime(adminTimestamp, 'en')
      expect(result).not.toBe('-')
      expect(result).toContain('2026')
    })

    it('returns fallback for invalid date', () => {
      expect(formatDateTime(null)).toBe('-')
      expect(formatDateTime(undefined)).toBe('-')
      expect(formatDateTime('invalid')).toBe('-')
    })
  })

  describe('formatDate and formatTime', () => {
    it('formats date as DD/MM/YYYY', () => {
      const result = formatDate(testDate)
      expect(result).toBe('20/11/2026')
    })

    it('formats time as HH:MM', () => {
      const result = formatTime(testDate)
      expect(result).toBe('14:30')
    })

    it('formats plain Firestore timestamp for formatDate and formatTime', () => {
      const plainTimestamp = {
        seconds: Math.floor(testDate.getTime() / 1000),
        nanoseconds: 0,
      }
      expect(formatDate(plainTimestamp)).toBe('20/11/2026')
      expect(formatTime(plainTimestamp)).toBe('14:30')
    })

    it('returns fallback for invalid inputs', () => {
      expect(formatDate(null)).toBe('-')
      expect(formatTime(null)).toBe('-')
    })
  })

  describe('toLocalDayKey', () => {
    it('keys a timestamp by its local calendar day, not the UTC one', () => {
      const justAfterMidnight = new Date(2026, 11, 3, 0, 10)
      const justBeforeMidnight = new Date(2026, 11, 8, 23, 50)

      expect(toLocalDayKey(justAfterMidnight)).toBe('2026-12-03')
      expect(toLocalDayKey(justAfterMidnight.getTime())).toBe('2026-12-03')
      expect(toLocalDayKey(justBeforeMidnight)).toBe('2026-12-08')
    })

    it('agrees with the day formatDateTime prints', () => {
      const date = new Date(2026, 0, 1, 0, 5)
      expect(toLocalDayKey(date)).toBe('2026-01-01')
      expect(formatDateTime(date, 'en')).toContain('January 1, 2026')
    })

    it('pads single-digit months and days', () => {
      expect(toLocalDayKey(new Date(2026, 2, 9, 12, 0))).toBe('2026-03-09')
    })

    it('reads Firestore timestamps', () => {
      const date = new Date(2026, 5, 17, 12, 0)
      expect(
        toLocalDayKey({
          seconds: Math.floor(date.getTime() / 1000),
          nanoseconds: 0,
        }),
      ).toBe('2026-06-17')
      expect(
        toLocalDayKey({ _seconds: Math.floor(date.getTime() / 1000) }),
      ).toBe('2026-06-17')
    })

    it('returns null for missing or unparseable values', () => {
      expect(toLocalDayKey(null)).toBeNull()
      expect(toLocalDayKey(undefined)).toBeNull()
      expect(toLocalDayKey('invalid')).toBeNull()
      expect(toLocalDayKey({})).toBeNull()
    })
  })

  describe('toSortableTimestamp', () => {
    it('turns numbers, ISO strings and Firestore timestamps into milliseconds', () => {
      const ms = testDate.getTime()
      expect(toSortableTimestamp(ms)).toBe(ms)
      expect(toSortableTimestamp(testDate.toISOString())).toBe(ms)
      expect(toSortableTimestamp({ toMillis: () => ms })).toBe(ms)
    })

    it('returns 0 for missing or invalid dates', () => {
      expect(toSortableTimestamp(undefined)).toBe(0)
      expect(toSortableTimestamp('invalid')).toBe(0)
    })
  })
})
