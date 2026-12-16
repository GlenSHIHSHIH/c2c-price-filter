import type { ListingItem, PlatformId } from '../types'
import { parsePrice } from '../core/priceParser'
import { parseRelativeDaysAgo } from '../core/timeParser'
import { EXTENSION_UI_SELECTOR } from '../content/constants'

const TIME_HINT = /分鐘前|分钟前|小時前|小时前|天前|週前|周前|個月前|个月前|年前|剛剛|刚刚|昨天|前天|yesterday|just now|ago/i
const SOLD_HINT = /已售出|已售完|已保留|售完|缺貨|\b(?:sold out|sold|reserved)\b/i

interface PriceCandidate {
  readonly text: string
  readonly score: number
}

/** 由商品卡片組成契約要求的 ListingItem。 */
export function buildListing(options: {
  readonly platform: PlatformId
  readonly id: string
  readonly card: HTMLElement
  readonly anchor: HTMLAnchorElement
  readonly sellerId: string | null
  readonly sellerName: string | null
}): ListingItem {
  const rawPriceText = findPriceText(options.card)
  return {
    id: options.id,
    platform: options.platform,
    element: options.card,
    title: findTitle(options.card, options.anchor, rawPriceText),
    price: rawPriceText === '' ? null : parsePrice(rawPriceText),
    rawPriceText,
    sellerId: options.sellerId,
    sellerName: options.sellerName,
    isSold: detectSold(options.card),
    listedDaysAgo: findListedDays(options.card),
    url: options.anchor.href || null,
  }
}

/** 依商品識別碼往上找出整張卡片，同一張卡的重複連結不會被拆開。 */
export function climbToCard(
  anchor: HTMLAnchorElement,
  keyOf: (anchor: HTMLAnchorElement) => string | null,
): HTMLElement {
  let current: HTMLElement = anchor
  while (current.parentElement) {
    const parent = current.parentElement
    if (parent.closest(EXTENSION_UI_SELECTOR)) break
    const keys = new Set<string>()
    for (const link of parent.querySelectorAll('a[href]')) {
      if (!(link instanceof HTMLAnchorElement) || link.closest(EXTENSION_UI_SELECTOR)) continue
      const key = keyOf(link)
      if (key !== null) keys.add(key)
    }
    if (keys.size > 1) break
    current = parent
    if (current.tagName === 'LI' || current.tagName === 'ARTICLE' || current.getAttribute('role') === 'listitem') {
      break
    }
  }
  return current
}

export function collectAnchors(
  root: ParentNode,
  accept: (anchor: HTMLAnchorElement) => boolean,
): HTMLAnchorElement[] {
  const anchors: HTMLAnchorElement[] = []
  for (const node of root.querySelectorAll('a[href]')) {
    if (!(node instanceof HTMLAnchorElement) || node.closest(EXTENSION_UI_SELECTOR)) continue
    if (accept(node)) anchors.push(node)
  }
  return anchors
}

export function getPageBannerMount(doc: Document): HTMLElement | null {
  return doc.body
}

export function pathnameOf(anchor: HTMLAnchorElement): string {
  try {
    return new URL(anchor.href, 'https://localhost').pathname
  } catch {
    return ''
  }
}

function findPriceText(card: HTMLElement): string {
  let best: PriceCandidate | null = null
  const elements: Element[] = [card, ...card.querySelectorAll('*')]
  for (const element of elements) {
    if (element.closest(EXTENSION_UI_SELECTOR) || element.closest('del, s')) continue
    const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim()
    const context = (element.parentElement?.textContent ?? text).replace(/\s+/g, ' ')
    const score = scorePrice(text, context)
    if (score === null) continue
    if (
      best === null ||
      score < best.score ||
      (score === best.score && text.length < best.text.length)
    ) {
      best = { text, score }
    }
  }
  return best?.text ?? ''
}

function scorePrice(text: string, context: string): number | null {
  if (text === '' || text.length > 40 || TIME_HINT.test(text)) return null
  const compact = text.replace(/\s+/g, '')
  if (/^(?:免費|免费|free)$/i.test(compact)) return 0
  if (/(?:NT\$|\$|＄)/.test(text) && parsePrice(text) !== null) return 0
  if (/[元圓]/.test(text) && parsePrice(text) !== null) return 1
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(compact)) return 2
  if (/^\d{1,7}(?:\.\d{1,2})?$/.test(compact) && /(?:NT\$|\$|＄|[元圓])/.test(context)) return 3
  return null
}

function findTitle(card: HTMLElement, anchor: HTMLAnchorElement, priceText: string): string {
  const candidates: string[] = []
  const ariaLabel = anchor.getAttribute('aria-label')
  if (ariaLabel) candidates.push(ariaLabel)
  for (const node of card.querySelectorAll('[data-testid], h1, h2, h3, h4, img[alt]')) {
    if (node.closest(EXTENSION_UI_SELECTOR)) continue
    const testId = node.getAttribute('data-testid') ?? ''
    if (/title|name/i.test(testId)) candidates.push(node.textContent ?? '')
    if (/^H[1-4]$/.test(node.tagName)) candidates.push(node.textContent ?? '')
    const alt = node.getAttribute('alt')
    if (alt) candidates.push(alt)
  }
  candidates.push(...textLines(card))

  for (const candidate of candidates) {
    const title = cleanTitle(candidate, priceText)
    if (title.length >= 1) return title
  }
  return ''
}

function cleanTitle(text: string, priceText: string): string {
  let title = text.replace(/\s+/g, ' ').trim()
  if (priceText !== '') title = title.replace(priceText, ' ')
  title = title.replace(/已售出|已售完|已保留|售完|缺貨/g, ' ')
  title = title.replace(/\b(?:sold out|sold|reserved)\b/gi, ' ')
  title = title.replace(/(?:NT\$|\$|＄)\s*\d[\d,]*(?:\.\d+)?/g, ' ')
  title = title.replace(/\d[\d,]*(?:\.\d+)?\s*[元圓]/g, ' ')
  title = title.replace(/^(?:免費|免费|free)$/i, ' ')
  return title.replace(/\s+/g, ' ').trim()
}

function textLines(card: HTMLElement): string[] {
  return (card.innerText || card.textContent || '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
}

function findListedDays(card: HTMLElement): number | null {
  const elements: Element[] = [card, ...card.querySelectorAll('*')]
  for (const element of elements) {
    if (element.closest(EXTENSION_UI_SELECTOR) || element.closest('del, s')) continue
    const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (text === '' || text.length > 32 || !TIME_HINT.test(text)) continue
    const days = parseRelativeDaysAgo(text)
    if (days !== null) return days
  }
  return null
}

function detectSold(card: HTMLElement): boolean {
  return SOLD_HINT.test(card.textContent ?? '')
}
