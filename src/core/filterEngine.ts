import type { EvaluationResult, FilterConfig, FilterReason, FilteredListing, ListingItem } from '../types'
import { isPlaceholderPrice } from './priceParser'
import { calculatePriceStats, percentileInclusive } from './statsCalculator'

/** 依設定評估商品清單，並彙總價格統計。 */
export function evaluateListings(
  items: readonly ListingItem[],
  config: FilterConfig,
): EvaluationResult {
  const occurrences = new Map<string, number>()
  const drafts: FilteredListing[] = items.map((item, index) => {
    const reasons: FilterReason[] = []
    const price = finitePrice(item.price)
    if (price !== null) {
      if (price < config.minPrice) {
        reasons.push(createReason('price_too_low', '價格過低', `低於最低價 ${config.minPrice}`))
      }
      if (price > config.maxPrice) {
        reasons.push(createReason('price_too_high', '價格過高', `高於最高價 ${config.maxPrice}`))
      }
      if (isPlaceholderPrice(price)) {
        reasons.push(createReason('price_placeholder', '假價格'))
      }
    }

    if (item.isSold) {
      const staleByAge = item.listedDaysAgo !== null && item.listedDaysAgo > config.soldMaxDays
      const staleWithoutDate = item.listedDaysAgo === null && config.filterSoldWithoutDate
      if (staleByAge || staleWithoutDate) {
        reasons.push(createReason('sold_stale', '已售出'))
      }
    }

    const sellerKey = sellerCountKey(item, index)
    const sellerOccurrence = (occurrences.get(sellerKey) ?? 0) + 1
    occurrences.set(sellerKey, sellerOccurrence)
    if (sellerOccurrence > config.maxListingsPerSeller) {
      reasons.push(
        createReason('seller_spam', `洗版 #${sellerOccurrence}`, `超過同賣家上限 ${config.maxListingsPerSeller}`),
      )
    }

    return {
      item,
      isFiltered: reasons.length > 0,
      reasons,
      sellerOccurrence,
    }
  })

  const listings = applyIqrOutliers(drafts, config)
  return {
    listings,
    stats: calculatePriceStats(listings),
  }
}

function applyIqrOutliers(listings: readonly FilteredListing[], config: FilterConfig): readonly FilteredListing[] {
  if (!config.enableIqrOutlier) return listings

  const sample = listings.filter((listing) => !listing.isFiltered && finitePrice(listing.item.price) !== null)
  if (sample.length < 5) return listings

  const prices = sample.flatMap((listing) => {
    const price = finitePrice(listing.item.price)
    return price === null ? [] : [price]
  })
  prices.sort((left, right) => left - right)
  const q1 = percentileInclusive(prices, 0.25)
  const q3 = percentileInclusive(prices, 0.75)
  if (q1 === null || q3 === null) return listings

  const iqr = q3 - q1
  if (iqr <= 0) return listings

  const lower = Math.max(0, q1 - 1.5 * iqr)
  const upper = q3 + 1.5 * iqr
  const outliers = new Set<FilteredListing>()
  for (const listing of sample) {
    const price = finitePrice(listing.item.price)
    if (price !== null && (price < lower || price > upper)) outliers.add(listing)
  }
  if (outliers.size === 0) return listings

  return listings.map((listing) => {
    if (!outliers.has(listing)) return listing
    return {
      ...listing,
      isFiltered: true,
      reasons: [
        ...listing.reasons,
        createReason('price_outlier', '價格離群', `超出 ${Math.round(lower)}–${Math.round(upper)}`),
      ],
    }
  })
}

function sellerCountKey(item: ListingItem, index: number): string {
  const sellerId = item.sellerId?.trim() ?? ''
  if (sellerId !== '') return `seller:${sellerId}`
  const normalizedTitle = normalizeTitle(item.title)
  if (normalizedTitle.length >= 4) return `title:${normalizedTitle}`
  return `solo:${index}`
}

function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function finitePrice(price: number | null): number | null {
  if (price === null || !Number.isFinite(price)) return null
  return price
}

function createReason(code: FilterReason['code'], label: string, detail?: string): FilterReason {
  return detail === undefined ? { code, label } : { code, label, detail }
}
