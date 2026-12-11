import type { ListingItem, PlatformAdapter } from '../types'
import { buildListing, climbToCard, collectAnchors, getPageBannerMount, pathnameOf } from './dom'

/** 旋轉拍賣頁面轉接器 */
export const carousellAdapter: PlatformAdapter = {
  platformId: 'carousell',
  displayName: '旋轉拍賣',
  matches(url: URL): boolean {
    const host = url.hostname.toLowerCase()
    return host === 'carousell.com' || host.endsWith('.carousell.com')
  },
  isSearchPage(url: URL): boolean {
    return this.matches(url) && !/^\/p\/[^/]+/.test(url.pathname)
  },
  extractListings(root: ParentNode): ListingItem[] {
    const listings: ListingItem[] = []
    const seen = new Set<string>()
    for (const anchor of collectAnchors(root, (link) => carousellId(link) !== null)) {
      const id = carousellId(anchor)
      if (id === null || seen.has(id)) continue
      seen.add(id)
      const card = climbToCard(anchor, carousellId)
      const seller = findSeller(card)
      listings.push(
        buildListing({
          platform: 'carousell',
          id,
          card,
          anchor,
          sellerId: seller.id,
          sellerName: seller.name,
        }),
      )
    }
    return listings
  },
  getBannerMountTarget(doc: Document): HTMLElement | null {
    return getPageBannerMount(doc)
  },
}

function carousellId(anchor: HTMLAnchorElement): string | null {
  const segment = pathnameOf(anchor).match(/^\/p\/([^/]+)/)?.[1]
  if (segment === undefined || segment === '') return null
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

function findSeller(card: HTMLElement): { id: string | null; name: string | null } {
  for (const link of card.querySelectorAll('a[href*="/u/"]')) {
    if (!(link instanceof HTMLAnchorElement)) continue
    const sellerId = pathnameOf(link).match(/\/u\/([^/]+)/)?.[1]
    if (sellerId === undefined || sellerId === '') continue
    const decoded = safeDecode(sellerId)
    const name = link.textContent?.replace(/\s+/g, ' ').trim() || decoded
    return { id: decoded, name }
  }
  return { id: null, name: null }
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
