import { describe, expect, it } from 'vitest'
import { calculatePriceStats } from '../../src/core/statsCalculator'
import type { FilterReason } from '../../src/types'
import { evaluated, testListing } from '../helpers/listing'

describe('calculatePriceStats', () => {
  it('只統計未過濾且有價格的樣本，並四捨五入', () => {
    const stats = calculatePriceStats([
      evaluated({ item: testListing({ id: 'a', price: 10 }), sellerOccurrence: 1 }),
      evaluated({ item: testListing({ id: 'b', price: 11, sellerId: 'seller-b' }), sellerOccurrence: 1 }),
      evaluated({
        item: testListing({ id: 'hidden', price: 99999, sellerId: 'seller-c' }),
        isFiltered: true,
        reasons: [{ code: 'price_placeholder', label: '假價格' }],
        sellerOccurrence: 1,
      }),
    ])

    expect(stats.totalCount).toBe(3)
    expect(stats.validCount).toBe(2)
    expect(stats.filteredCount).toBe(1)
    expect(stats.averagePrice).toBe(11)
    expect(stats.medianPrice).toBe(11)
    expect(stats.minValidPrice).toBe(10)
    expect(stats.maxValidPrice).toBe(11)
    expect(stats.p25Price).toBe(10)
    expect(stats.p75Price).toBe(11)
    expect(stats.breakdown).toEqual({ priceAnomaly: 1, soldStale: 0, sellerSpam: 0 })
  })

  it('沒有有效樣本時價格統計為 null，分類計數仍可同時累加', () => {
    const reasons: FilterReason[] = [
      { code: 'price_too_low', label: '價格過低' },
      { code: 'sold_stale', label: '已售出' },
      { code: 'seller_spam', label: '洗版 #4' },
    ]
    const stats = calculatePriceStats([
      evaluated({
        item: testListing({ id: 'bad', price: 1 }),
        isFiltered: true,
        reasons,
        sellerOccurrence: 4,
      }),
    ])

    expect(stats.validCount).toBe(0)
    expect(stats.averagePrice).toBeNull()
    expect(stats.medianPrice).toBeNull()
    expect(stats.minValidPrice).toBeNull()
    expect(stats.maxValidPrice).toBeNull()
    expect(stats.p25Price).toBeNull()
    expect(stats.p75Price).toBeNull()
    expect(stats.breakdown).toEqual({ priceAnomaly: 1, soldStale: 1, sellerSpam: 1 })
  })

  it('五筆有效價格的中位數與四分位使用線性插值', () => {
    const stats = calculatePriceStats(
      [100, 110, 120, 130, 140].map((price, index) =>
        evaluated({
          item: testListing({ id: `q${index}`, price, sellerId: `seller-${index}` }),
          sellerOccurrence: 1,
        }),
      ),
    )

    expect(stats).toMatchObject({
      validCount: 5,
      averagePrice: 120,
      medianPrice: 120,
      minValidPrice: 100,
      maxValidPrice: 140,
      p25Price: 110,
      p75Price: 130,
    })
  })
})
