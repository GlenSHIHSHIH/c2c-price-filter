const EXPLICIT_PLACEHOLDER_PRICES = new Set<number>([
  9999, 99999, 999999, 12345, 123456, 1234567, 88888, 888888, 66666, 666666, 77777, 55555,
])

const NUMBER_PATTERN = /(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?/g

/** 將原始價格文字解析為數值；區間價取較低價，無法解析時回傳 null。 */
export function parsePrice(rawText: string): number | null {
  const text = rawText.replace(/\u00a0/g, ' ').trim()
  if (text === '') return null

  const compact = text.replace(/\s+/g, '')
  const hasFreeWord = /免費|免费|free/i.test(compact)
  const matches = [...text.matchAll(NUMBER_PATTERN)]
  if (matches.length === 0) {
    return hasFreeWord ? 0 : null
  }

  const values: number[] = []
  for (const match of matches) {
    const rawNumber = match[0]?.replace(/,/g, '')
    if (rawNumber === undefined) continue
    const value = Number(rawNumber)
    if (Number.isFinite(value)) values.push(value)
  }
  if (values.length === 0) return hasFreeWord ? 0 : null

  let lowest = values[0]
  if (lowest === undefined) return null
  for (const value of values) {
    if (value < lowest) lowest = value
  }
  return lowest
}

/** 判斷數值是否為不具參考價值的占位價格。 */
export function isPlaceholderPrice(price: number): boolean {
  if (!Number.isFinite(price) || !Number.isInteger(price) || price <= 0) return false
  if (EXPLICIT_PLACEHOLDER_PRICES.has(price)) return true

  const digits = String(price)
  if (digits.length >= 5 && isRepeatedDigit(digits)) return true
  if (digits.length >= 5 && isConsecutiveAscending(digits)) return true
  return false
}

function isRepeatedDigit(digits: string): boolean {
  const first = digits[0]
  if (first === undefined) return false
  for (const digit of digits) {
    if (digit !== first) return false
  }
  return true
}

function isConsecutiveAscending(digits: string): boolean {
  for (let index = 1; index < digits.length; index += 1) {
    const current = digits[index]
    const previous = digits[index - 1]
    if (current === undefined || previous === undefined) return false
    if (Number(current) !== Number(previous) + 1) return false
  }
  return true
}
