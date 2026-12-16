import type { ListingItem, PlatformAdapter } from '../types'
import { buildListing, climbToCard, collectAnchors, getPageBannerMount, pathnameOf } from './dom'

/** Coupang 酷澎台灣站頁面轉接器 */
export const coupangAdapter: PlatformAdapter = {
  platformId: 'coupang',
  matches(url: URL): boolean {
    const host = url.hostname.toLowerCase()
    return host === 'tw.coupang.com' || host.endsWith('.tw.coupang.com')
  },
  isSearchPage(url: URL): boolean {
    return (
      this.matches(url) &&
      !/^\/products(?:\/|$)/.test(url.pathname) &&
      !/^\/vp\/products(?:\/|$)/.test(url.pathname)
    )
  },
  extractListings(root: ParentNode): ListingItem[] {
    const listings: ListingItem[] = []
    const seen = new Set<string>()
    for (const anchor of collectAnchors(root, (link) => coupangId(link) !== null)) {
      const id = coupangId(anchor)
      if (id === null || seen.has(id)) continue
      seen.add(id)
      const card = climbToCard(anchor, coupangId)
      listings.push(
        buildListing({
          platform: 'coupang',
          id,
          card,
          anchor,
          sellerId: null,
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

function coupangId(anchor: HTMLAnchorElement): string | null {
  const pathname = pathnameOf(anchor)
  return (
    pathname.match(/^\/products\/(?:.*-)?(\d+)\/?$/)?.[1] ??
    pathname.match(/^\/vp\/products\/(\d+)/)?.[1] ??
    null
  )
}
