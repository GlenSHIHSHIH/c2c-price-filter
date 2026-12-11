import { describe, expect, it } from 'vitest'
import { parseRelativeDaysAgo } from '../../src/core/timeParser'

describe('parseRelativeDaysAgo', () => {
  it.each([
    ['剛剛', 0],
    ['5分鐘前', 0],
    ['3小時前', 0],
    ['2 hours ago', 0],
    ['an hour ago', 0],
    ['昨天', 1],
    ['yesterday', 1],
    ['4天前', 4],
    ['4 days ago', 4],
    ['2週前', 14],
    ['2周前', 14],
    ['2 weeks ago', 14],
    ['1個月前', 30],
    ['1 month ago', 30],
    ['1年前', 365],
    ['1 year ago', 365],
  ])('解析 %s 為 %s 天', (rawText, expected) => {
    expect(parseRelativeDaysAgo(rawText)).toBe(expected)
  })

  it.each(['', '上架很久', '2024/01/01'])('無法解析 %s', (rawText) => {
    expect(parseRelativeDaysAgo(rawText)).toBeNull()
  })
})
