import type { ListingItem, PlatformAdapter } from '../types'
import { buildListing, climbToCard, collectAnchors, getPageBannerMount } from './dom'

/** Facebook Marketplace 頁面轉接器 */
export const facebookMarketplaceAdapter: PlatformAdapter = {
  platformId: 'facebook_marketplace',
  displayName: 'Facebook Marketplace',
  matches(url: URL): boolean {
    const host = url.hostname.toLowerCase()
    const isHost = host === 'www.facebook.com' || host === 'm.facebook.com'
    return isHost && isMarketplacePath(url.pathname)
  },
  isSearchPage(url: URL): boolean {
    if (!this.matches(url)) return false
    const path = url.pathname
    return path !== '/marketplace/item' && !path.startsWith('/marketplace/item/')
  },
  extractListings(root: ParentNode): ListingItem[] {
    const listings: ListingItem[] = []
    const seen = new Set<string>()
    for (const anchor of collectAnchors(root, (link) => facebookItemId(link.href) !== null)) {
      const id = facebookItemId(anchor.href)
      if (id === null || seen.has(id)) continue
      seen.add(id)
      const card = climbToCard(anchor, (link) => facebookItemId(link.href))
      listings.push(
        buildListing({
          platform: 'facebook_marketplace',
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

function isMarketplacePath(pathname: string): boolean {
  return pathname === '/marketplace' || pathname.startsWith('/marketplace/')
}

function facebookItemId(href: string): string | null {
  return href.match(/\/marketplace\/item\/(\d+)/)?.[1] ?? null
}
