import type { FilterConfig, FilteredListing, ListingItem } from '../../src/types'
import { DEFAULT_FILTER_CONFIG } from '../../src/storage/config'

export function testConfig(patch: Partial<FilterConfig> = {}): FilterConfig {
  return {
    ...DEFAULT_FILTER_CONFIG,
    ...patch,
    platforms: {
      ...DEFAULT_FILTER_CONFIG.platforms,
      ...patch.platforms,
    },
  }
}

export function testListing(patch: Partial<ListingItem> & Pick<ListingItem, 'id'>): ListingItem {
  return {
    platform: 'carousell',
    element: document.createElement('article'),
    title: patch.id,
    price: 100,
    rawPriceText: String(patch.price ?? 100),
    sellerId: 'seller-a',
    sellerName: 'A',
    isSold: false,
    listedDaysAgo: 1,
    url: null,
    ...patch,
  }
}

export function evaluated(patch: Partial<FilteredListing> & Pick<FilteredListing, 'item'>): FilteredListing {
  return {
    isFiltered: false,
    reasons: [],
    sellerOccurrence: 1,
    ...patch,
  }
}
