import type { EvaluationResult, FilterConfig, FilterReason, FilteredListing, ListingItem } from '../types'
import { resolveLocale, t, type LocaleId } from '../i18n'
import { isPlaceholderPrice } from './priceParser'
import { calculatePriceStats, percentileInclusive } from './statsCalculator'

/** 依設定評估商品清單，並彙總價格統計。 */
export function evaluateListings(
  items: readonly ListingItem[],
  config: FilterConfig,
): EvaluationResult {
  const locale = resolveLocale(config.locale)
  const occurrences = new Map<string, number>()
  const drafts: FilteredListing[] = items.map((item, index) => {
    const reasons: FilterReason[] = []
    const price = finitePrice(item.price)
    if (price !== null) {
      if (price < config.minPrice) {
        reasons.push(
          createReason(
            'price_too_low',
            t(locale, 'reasonPriceTooLow'),
            t(locale, 'reasonPriceTooLowDetail', { min: config.minPrice }),
          ),
        )
      }
      if (price > config.maxPrice) {
        reasons.push(
          createReason(
            'price_too_high',
            t(locale, 'reasonPriceTooHigh'),
            t(locale, 'reasonPriceTooHighDetail', { max: config.maxPrice }),
          ),
        )
      }
      if (isPlaceholderPrice(price)) {
        reasons.push(createReason('price_placeholder', t(locale, 'reasonPlaceholderPrice')))
      }
    }

    if (item.isSold) {
      const staleByAge = item.listedDaysAgo !== null && item.listedDaysAgo > config.soldMaxDays
      const staleWithoutDate = item.listedDaysAgo === null && config.filterSoldWithoutDate
      if (staleByAge || staleWithoutDate) {
        reasons.push(createReason('sold_stale', t(locale, 'reasonSoldStale')))
      }
    }

    const sellerKey = sellerCountKey(item, index)
    const sellerOccurrence = (occurrences.get(sellerKey) ?? 0) + 1
    occurrences.set(sellerKey, sellerOccurrence)
    if (sellerOccurrence > config.maxListingsPerSeller) {
      reasons.push(
        createReason(
          'seller_spam',
          t(locale, 'reasonSellerSpam', { n: sellerOccurrence }),
          t(locale, 'reasonSellerSpamDetail', { max: config.maxListingsPerSeller }),
        ),
      )
    }

    return {
      item,
      isFiltered: reasons.length > 0,
      reasons,
      sellerOccurrence,
    }
  })

  const listings = applyIqrOutliers(drafts, config, locale)
  return {
    listings,
    stats: calculatePriceStats(listings),
  }
}

function applyIqrOutliers(
  listings: readonly FilteredListing[],
  config: FilterConfig,
  locale: LocaleId,
): readonly FilteredListing[] {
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
        createReason(
          'price_outlier',
          t(locale, 'reasonPriceOutlier'),
          t(locale, 'reasonPriceOutlierDetail', { lower: Math.round(lower), upper: Math.round(upper) }),
        ),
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
