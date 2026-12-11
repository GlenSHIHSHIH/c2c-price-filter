import type { ListingItem, PlatformAdapter } from '../types'
import { buildListing, climbToCard, collectAnchors, getPageBannerMount } from './dom'

interface ShopeeIdentity {
  readonly shopId: string
  readonly itemId: string
}

/** 蝦皮購物頁面轉接器 */
export const shopeeAdapter: PlatformAdapter = {
  platformId: 'shopee',
  displayName: '蝦皮購物',
  matches(url: URL): boolean {
    const host = url.hostname.toLowerCase()
    return host === 'shopee.tw' || host.endsWith('.shopee.tw')
  },
  isSearchPage(url: URL): boolean {
    return this.matches(url) && shopeeIdentity(`${url.pathname}${url.search}`) === null
  },
  extractListings(root: ParentNode): ListingItem[] {
    const listings: ListingItem[] = []
    const seen = new Set<string>()
    for (const anchor of collectAnchors(root, (link) => shopeeIdentity(link.href) !== null)) {
      const identity = shopeeIdentity(anchor.href)
      if (identity === null) continue
      const id = `${identity.shopId}.${identity.itemId}`
      if (seen.has(id)) continue
      seen.add(id)
      const card = climbToCard(anchor, (link) => {
        const next = shopeeIdentity(link.href)
        return next === null ? null : `${next.shopId}.${next.itemId}`
      })
      listings.push(
        buildListing({
          platform: 'shopee',
          id,
          card,
          anchor,
          sellerId: identity.shopId,
          sellerName: null,
        }),
      )
    }
    return listings
  },
  getBannerMountTarget(doc: Document): HTMLElement | null {
    return getPageBannerMount(doc)
  },
}

function shopeeIdentity(value: string): ShopeeIdentity | null {
  let decoded = value
  try {
    decoded = decodeURIComponent(value)
  } catch {
    decoded = value
  }
  const modern = decoded.match(/-i\.(\d+)\.(\d+)/)
  const modernShopId = modern?.[1]
  const modernItemId = modern?.[2]
  if (modernShopId !== undefined && modernItemId !== undefined) {
    return { shopId: modernShopId, itemId: modernItemId }
  }
  const legacy = decoded.match(/\/product\/(\d+)\/(\d+)/)
  const legacyShopId = legacy?.[1]
  const legacyItemId = legacy?.[2]
  if (legacyShopId !== undefined && legacyItemId !== undefined) {
    return { shopId: legacyShopId, itemId: legacyItemId }
  }
  return null
}
