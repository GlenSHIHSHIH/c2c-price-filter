/** 將相對時間文字解析為距今天數；無法解析時回傳 null。 */
export function parseRelativeDaysAgo(rawText: string): number | null {
  const raw = rawText.trim()
  if (raw === '') return null
  const text = raw.toLowerCase()

  const years = firstNumber(text, [/(\d+)\s*年前/, /(\d+)\s*years?\s*ago/])
  if (years !== null) return years * 365
  if (raw.includes('去年') || /\ba\s+year\s+ago\b/.test(text)) return 365

  const months = firstNumber(text, [/(\d+)\s*個月前/, /(\d+)\s*个月前/, /(\d+)\s*months?\s*ago/])
  if (months !== null) return months * 30
  if (/\ba\s+month\s+ago\b/.test(text)) return 30

  const weeks = firstNumber(text, [/(\d+)\s*[週周]前/, /(\d+)\s*weeks?\s*ago/])
  if (weeks !== null) return weeks * 7
  if (/\ba\s+week\s+ago\b/.test(text)) return 7

  if (raw.includes('昨天') || text.includes('yesterday')) return 1

  const days = firstNumber(text, [/(\d+)\s*天前/, /(\d+)\s*days?\s*ago/])
  if (days !== null) return days
  if (/\ba\s+day\s+ago\b/.test(text) || raw.includes('前天')) return raw.includes('前天') ? 2 : 1

  if (
    raw.includes('剛剛') ||
    raw.includes('刚刚') ||
    text.includes('just now') ||
    /分鐘前|分钟前|小時前|小时前/.test(raw) ||
    /\b(?:an?\s+)?(?:minutes?|hours?)\s+ago\b/.test(text)
  ) {
    return 0
  }

  return null
}

function firstNumber(text: string, patterns: readonly RegExp[]): number | null {
  for (const pattern of patterns) {
    const matched = text.match(pattern)?.[1]
    if (matched === undefined) continue
    const value = Number(matched)
    if (Number.isInteger(value) && value >= 0) return value
  }
  return null
}
