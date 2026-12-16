import { describe, expect, it } from 'vitest'
import { evaluateListings } from '../../src/core/filterEngine'
import { testConfig, testListing } from '../helpers/listing'

describe('evaluateListings', () => {
  it('標記過低、過高與假價，並讓同一筆同時命中多個價格原因', () => {
    const result = evaluateListings(
      [
        testListing({ id: 'low', price: 5 }),
        testListing({ id: 'high-fake', price: 999999, sellerId: 'seller-b' }),
        testListing({ id: 'placeholder', price: 99999, sellerId: 'seller-c' }),
        testListing({ id: 'normal', price: 1200, sellerId: 'seller-d' }),
        testListing({ id: 'unknown', price: null, sellerId: 'seller-e' }),
      ],
      testConfig({ locale: 'zh-TW' }),
    )

    expect(result.listings.map((listing) => listing.item.id)).toEqual([
      'low',
      'high-fake',
      'placeholder',
      'normal',
      'unknown',
    ])
    expect(result.listings[0]?.reasons.map((reason) => reason.code)).toEqual(['price_too_low'])
    expect(result.listings[1]?.reasons.map((reason) => reason.code)).toEqual([
      'price_too_high',
      'price_placeholder',
    ])
    expect(result.listings[2]?.reasons.map((reason) => reason.code)).toEqual(['price_placeholder'])
    expect(result.listings[2]?.reasons[0]?.label).toBe('假價格')
    expect(result.listings[3]?.isFiltered).toBe(false)
    expect(result.listings[4]?.isFiltered).toBe(false)
    expect(result.stats.breakdown.priceAnomaly).toBe(3)
  })

  it('依已售天數與缺日期設定標記 sold_stale', () => {
    const items = [
      testListing({ id: 'fresh-sold', isSold: true, listedDaysAgo: 3, price: 300, sellerId: 's1' }),
      testListing({ id: 'old-sold', isSold: true, listedDaysAgo: 4, price: 300, sellerId: 's2' }),
      testListing({ id: 'undated', isSold: true, listedDaysAgo: null, price: 300, sellerId: 's3' }),
      testListing({ id: 'active', isSold: false, listedDaysAgo: 30, price: 300, sellerId: 's4' }),
    ]
    const filtered = evaluateListings(items, testConfig({ locale: 'zh-TW' }))
    expect(filtered.listings.find((listing) => listing.item.id === 'fresh-sold')?.isFiltered).toBe(false)
    expect(filtered.listings.find((listing) => listing.item.id === 'old-sold')?.reasons[0]?.code).toBe('sold_stale')
    expect(filtered.listings.find((listing) => listing.item.id === 'old-sold')?.reasons[0]?.label).toBe('已售出')
    expect(filtered.listings.find((listing) => listing.item.id === 'undated')?.isFiltered).toBe(true)
    expect(filtered.listings.find((listing) => listing.item.id === 'active')?.isFiltered).toBe(false)

    const keepUndated = evaluateListings(items, testConfig({ filterSoldWithoutDate: false }))
    expect(keepUndated.listings.find((listing) => listing.item.id === 'undated')?.isFiltered).toBe(false)
  })

  it('以 sellerId 計數，超過上限才標記洗版並從 1 起算', () => {
    const result = evaluateListings(
      [
        testListing({ id: 'a1', sellerId: 'shop', price: 200 }),
        testListing({ id: 'a2', sellerId: 'shop', price: 220 }),
        testListing({ id: 'a3', sellerId: 'shop', price: 240 }),
        testListing({ id: 'a4', sellerId: 'shop', price: 260 }),
      ],
      testConfig({ maxListingsPerSeller: 3, locale: 'zh-TW' }),
    )

    expect(result.listings.map((listing) => listing.sellerOccurrence)).toEqual([1, 2, 3, 4])
    expect(result.listings.slice(0, 3).every((listing) => listing.isFiltered === false)).toBe(true)
    expect(result.listings[3]?.reasons.map((reason) => reason.code)).toEqual(['seller_spam'])
    expect(result.listings[3]?.reasons[0]?.label).toBe('洗版 #4')
    expect(result.stats.breakdown.sellerSpam).toBe(1)
  })

  it('沒有 sellerId 時，用正規化標題計數，過短標題則各自獨立', () => {
    const grouped = evaluateListings(
      [
        testListing({ id: 't1', sellerId: null, title: 'iPhone 13!!', price: 500 }),
        testListing({ id: 't2', sellerId: null, title: 'iphone-13', price: 520 }),
      ],
      testConfig({ maxListingsPerSeller: 1 }),
    )
    expect(grouped.listings[1]?.sellerOccurrence).toBe(2)
    expect(grouped.listings[1]?.isFiltered).toBe(true)

    const separate = evaluateListings(
      [
        testListing({ id: 's1', sellerId: null, title: 'ab', price: 500 }),
        testListing({ id: 's2', sellerId: null, title: 'ab', price: 500 }),
      ],
      testConfig({ maxListingsPerSeller: 1 }),
    )
    expect(separate.listings.every((listing) => listing.sellerOccurrence === 1 && !listing.isFiltered)).toBe(true)
  })

  it('樣本至少 5 筆且 IQR 大於 0 時排除離群值，並不把已過濾價格算進樣本', () => {
    const prices = [100, 110, 120, 130, 140, 10000]
    const result = evaluateListings(
      prices.map((price, index) => testListing({ id: `p${index}`, price, sellerId: `seller-${index}` })),
      testConfig({ locale: 'zh-TW' }),
    )
    const outlier = result.listings[5]
    expect(outlier?.isFiltered).toBe(true)
    expect(outlier?.reasons.map((reason) => reason.code)).toEqual(['price_outlier'])
    expect(result.stats.validCount).toBe(5)
    expect(result.stats.averagePrice).toBe(120)
    expect(result.stats.filteredCount).toBe(1)

    const disabled = evaluateListings(
      prices.map((price, index) => testListing({ id: `d${index}`, price, sellerId: `seller-${index}` })),
      testConfig({ enableIqrOutlier: false }),
    )
    expect(disabled.listings.every((listing) => !listing.isFiltered)).toBe(true)

    const tooSmall = evaluateListings(
      [100, 110, 120, 10000].map((price, index) =>
        testListing({ id: `n${index}`, price, sellerId: `seller-${index}` }),
      ),
      testConfig({ locale: 'zh-TW' }),
    )
    expect(tooSmall.listings.every((listing) => !listing.isFiltered)).toBe(true)

    const prefiltered = evaluateListings(
      [1, 100, 110, 120, 130, 140].map((price, index) =>
        testListing({ id: `f${index}`, price, sellerId: `seller-${index}` }),
      ),
      testConfig({ minPrice: 10 }),
    )
    expect(prefiltered.listings[0]?.reasons.map((reason) => reason.code)).toEqual(['price_too_low'])
    expect(prefiltered.listings.slice(1).every((listing) => !listing.isFiltered)).toBe(true)
  })

  it('價格完全相同時不因 IQR 為 0 而過濾', () => {
    const result = evaluateListings(
      [100, 100, 100, 100, 100].map((price, index) =>
        testListing({ id: `same-${index}`, price, sellerId: `seller-${index}` }),
      ),
      testConfig({ locale: 'zh-TW' }),
    )
    expect(result.listings.every((listing) => !listing.isFiltered)).toBe(true)
  })

  it('依 config.locale 產出對應語系的過濾原因標籤與細節', () => {
    const result = evaluateListings(
      [
        testListing({ id: 'low', price: 5, sellerId: 's1' }),
        testListing({ id: 'high', price: 200000, sellerId: 's2' }),
        testListing({ id: 'placeholder', price: 99999, sellerId: 's3' }),
        testListing({ id: 'sold', isSold: true, listedDaysAgo: 10, price: 300, sellerId: 's4' }),
        testListing({ id: 'spam1', sellerId: 'spammer', price: 300 }),
        testListing({ id: 'spam2', sellerId: 'spammer', price: 310 }),
      ],
      testConfig({ locale: 'en', maxListingsPerSeller: 1 }),
    )

    expect(result.listings[0]?.reasons[0]).toEqual({
      code: 'price_too_low',
      label: 'Price too low',
      detail: 'Below minimum price 10',
    })
    expect(result.listings[1]?.reasons[0]).toEqual({
      code: 'price_too_high',
      label: 'Price too high',
      detail: 'Above maximum price 99999',
    })
    expect(result.listings[2]?.reasons[0]).toEqual({
      code: 'price_placeholder',
      label: 'Placeholder price',
    })
    expect(result.listings[3]?.reasons[0]).toEqual({
      code: 'sold_stale',
      label: 'Sold',
    })
    expect(result.listings[5]?.reasons[0]).toEqual({
      code: 'seller_spam',
      label: 'Spam #2',
      detail: 'Exceeds per-seller limit 1',
    })
  })
})
