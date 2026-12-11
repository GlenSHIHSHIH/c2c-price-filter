import { describe, expect, it } from 'vitest'
import { isPlaceholderPrice, parsePrice } from '../../src/core/priceParser'

describe('parsePrice', () => {
  it.each([
    ['NT$4,200', 4200],
    ['$4,200', 4200],
    ['NT$ 1,200', 1200],
    ['4,200元', 4200],
    ['免費', 0],
    ['Free', 0],
    ['FREE', 0],
    ['$1 - $50,000', 1],
    ['NT$4,200 - NT$8,000', 4200],
  ])('解析 %s 為 %s', (rawText, expected) => {
    expect(parsePrice(rawText)).toBe(expected)
  })

  it.each(['', '   ', '面議', '私訊議價', 'NT$'])('無法解析 %s', (rawText) => {
    expect(parsePrice(rawText)).toBeNull()
  })
})

describe('isPlaceholderPrice', () => {
  it.each([9999, 99999, 999999, 12345, 123456, 1234567, 88888, 888888, 66666, 666666, 77777, 55555, 44444, 11111])(
    '認定 %s 為假價',
    (price) => {
      expect(isPlaceholderPrice(price)).toBe(true)
    },
  )

  it.each([0, 1, 100, 999, 1234, 9998, 10000, 98765, 1111, 9999.5])('不把 %s 當成假價', (price) => {
    expect(isPlaceholderPrice(price)).toBe(false)
  })
})
