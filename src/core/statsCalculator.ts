import type { FilterReasonCode, FilteredListing, PriceStats } from '../types'

const PRICE_ANOMALY_CODES = new Set<FilterReasonCode>([
  'price_too_low',
  'price_too_high',
  'price_placeholder',
  'price_outlier',
])

/**
 * 以包含端點的線性插值計算百分位。
 * sortedValues 必須已由小到大排序。
 */
export function percentileInclusive(sortedValues: readonly number[], percentile: number): number | null {
  const count = sortedValues.length
  if (count === 0) return null
  const first = sortedValues[0]
  if (first === undefined) return null
  if (count === 1) return first

  const position = (count - 1) * percentile
  const lowerIndex = Math.floor(position)
  const upperIndex = Math.ceil(position)
  const lower = sortedValues[lowerIndex]
  const upper = sortedValues[upperIndex]
  if (lower === undefined || upper === undefined) return null
  const weight = position - lowerIndex
  return lower + (upper - lower) * weight
}

/** 由已評估商品計算價格統計與過濾分類計數。 */
export function calculatePriceStats(listings: readonly FilteredListing[]): PriceStats {
  const prices: number[] = []
  let filteredCount = 0
  let priceAnomaly = 0
  let soldStale = 0
  let sellerSpam = 0

  for (const listing of listings) {
    if (listing.isFiltered) filteredCount += 1
    const codes = new Set(listing.reasons.map((reason) => reason.code))
    if ([...codes].some((code) => PRICE_ANOMALY_CODES.has(code))) priceAnomaly += 1
    if (codes.has('sold_stale')) soldStale += 1
    if (codes.has('seller_spam')) sellerSpam += 1

    if (!listing.isFiltered && listing.item.price !== null && Number.isFinite(listing.item.price)) {
      prices.push(listing.item.price)
    }
  }

  const sorted = [...prices].sort((left, right) => left - right)
  const minimum = sorted[0]
  const maximum = sorted[sorted.length - 1]

  return {
    totalCount: listings.length,
    validCount: sorted.length,
    filteredCount,
    averagePrice: roundStat(average(sorted)),
    medianPrice: roundStat(percentileInclusive(sorted, 0.5)),
    minValidPrice: minimum === undefined ? null : Math.round(minimum),
    maxValidPrice: maximum === undefined ? null : Math.round(maximum),
    p25Price: roundStat(percentileInclusive(sorted, 0.25)),
    p75Price: roundStat(percentileInclusive(sorted, 0.75)),
    breakdown: {
      priceAnomaly,
      soldStale,
      sellerSpam,
    },
  }
}

function average(values: readonly number[]): number | null {
  if (values.length === 0) return null
  let sum = 0
  for (const value of values) sum += value
  return sum / values.length
}

function roundStat(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null
  return Math.round(value)
}
