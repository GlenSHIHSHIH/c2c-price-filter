import type { FilterConfig, FilterDisplayMode, FilteredListing, PriceStats } from '../types'
import { isRtl, resolveLocale, t, type LocaleId } from '../i18n'
import { EXTENSION_UI_ATTR } from './constants'

/** 統計橫幅的渲染參數 */
export interface RenderBannerParams {
  /** 橫幅掛載目標 */
  readonly mountTarget: HTMLElement
  /** 要顯示的價格統計 */
  readonly stats: PriceStats
  /** 目前過濾設定 */
  readonly config: FilterConfig
  /** 平台顯示名稱，應已依 config.locale 在地化 */
  readonly platformName?: string
  /** 是否暫時顯示全部商品 */
  readonly showAll?: boolean
  /** 切換半透明與隱藏 */
  readonly onToggleDisplayMode?: () => void
  /** 暫時顯示全部或恢復過濾 */
  readonly onToggleShowAll?: () => void
  /** 開啟設定視窗 */
  readonly onOpenSettings?: () => void
}

/** 商品卡片過濾效果的套用參數 */
export interface ApplyCardEffectsParams {
  /** 已評估的商品清單 */
  readonly listings: readonly FilteredListing[]
  /** 被過濾商品的呈現方式 */
  readonly displayMode: FilterDisplayMode
  /** 徽章文字使用的語系，用於串接多個原因；未提供時跟隨瀏覽器語言 */
  readonly locale?: LocaleId
  /** UI 字型大小 */
  readonly fontSize?: number
}

const PREV_OPACITY = 'data-c2c-pf-prev-opacity'
const PREV_DISPLAY = 'data-c2c-pf-prev-display'
const PREV_POSITION = 'data-c2c-pf-prev-position'
const STYLED_ATTR = 'data-c2c-pf-styled'

/** 在掛載點渲染或更新統計橫幅。 */
export function renderBanner(params: RenderBannerParams): void {
  const locale = resolveLocale(params.config.locale)
  const host = ensureBannerHost(params.mountTarget)
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  shadow.replaceChildren()

  const style = document.createElement('style')
  style.textContent = BANNER_STYLE
  const panel = document.createElement('section')
  panel.className = 'panel'
  panel.lang = locale
  panel.dir = isRtl(locale) ? 'rtl' : 'ltr'
  panel.style.fontSize = `${params.config.fontSize}px`

  if (params.platformName) {
    const platform = document.createElement('p')
    platform.className = 'platform'
    platform.textContent = params.platformName
    panel.append(platform)
  }

  const summary = document.createElement('p')
  summary.className = 'summary'
  summary.textContent = formatSummary(params.stats, locale)
  panel.append(summary)

  const actions = document.createElement('div')
  actions.className = 'actions'
  actions.append(
    createButton('toggle-display-mode', t(locale, 'bannerToggleDisplayMode'), params.onToggleDisplayMode),
    createButton(
      'toggle-show-all',
      t(locale, params.showAll ? 'bannerRestoreFilter' : 'bannerShowAll'),
      params.onToggleShowAll,
      params.showAll === true,
    ),
    createButton('open-settings', t(locale, 'bannerSettings'), params.onOpenSettings),
  )
  panel.append(actions)
  shadow.append(style, panel)
}

/** 依評估結果對商品卡片套用淡化或隱藏。 */
export function applyCardEffects(params: ApplyCardEffectsParams): void {
  const separator = t(params.locale ?? resolveLocale('auto'), 'listSeparator')
  const baseFontSize = params.fontSize ?? 13
  const badgeFontSize = Math.max(10, Math.round(baseFontSize * 0.92))
  for (const listing of params.listings) {
    const card = listing.item.element
    if (!listing.isFiltered) {
      restoreElement(card)
      continue
    }
    if (params.displayMode === 'hidden') {
      applyHidden(card)
      continue
    }
    applyDimmed(card, badgeLabel(listing, separator), badgeFontSize)
  }
}

/** 清除 root 範圍內先前套用的橫幅與卡片效果。 */
export function clearAllEffects(root: ParentNode): void {
  for (const node of root.querySelectorAll(`[${STYLED_ATTR}]`)) {
    if (node instanceof HTMLElement) restoreElement(node)
  }
  for (const node of root.querySelectorAll(`[${EXTENSION_UI_ATTR}="badge"], [${EXTENSION_UI_ATTR}="banner"]`)) {
    node.remove()
  }
}

function ensureBannerHost(mountTarget: HTMLElement): HTMLElement {
  for (const child of mountTarget.children) {
    if (child.getAttribute(EXTENSION_UI_ATTR) === 'banner' && child instanceof HTMLElement) return child
  }
  const host = document.createElement('div')
  host.setAttribute(EXTENSION_UI_ATTR, 'banner')
  host.style.position = 'sticky'
  host.style.top = '0'
  host.style.zIndex = '2147483647'
  mountTarget.prepend(host)
  return host
}

function createButton(action: string, label: string, onClick?: () => void, pressed = false): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.setAttribute('data-c2c-action', action)
  button.textContent = label
  button.setAttribute('aria-pressed', pressed ? 'true' : 'false')
  button.addEventListener('click', () => {
    onClick?.()
  })
  return button
}

function formatSummary(stats: PriceStats, locale: LocaleId): string {
  return t(locale, 'bannerSummary', {
    average: formatDollar(stats.averagePrice),
    median: formatDollar(stats.medianPrice),
    valid: stats.validCount,
    filtered: stats.filteredCount,
    anomaly: stats.breakdown.priceAnomaly,
    sold: stats.breakdown.soldStale,
    spam: stats.breakdown.sellerSpam,
  })
}

function formatDollar(value: number | null): string {
  if (value === null) return '—'
  return `$${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value)}`
}

function badgeLabel(listing: FilteredListing, separator: string): string {
  return listing.reasons.map((reason) => reason.label).join(separator)
}

function applyDimmed(card: HTMLElement, label: string, badgeFontSize: number): void {
  rememberStyle(card)
  card.style.display = card.getAttribute(PREV_DISPLAY) ?? ''
  card.style.opacity = '0.22'
  if (getComputedStyle(card).position === 'static') {
    remember(card, PREV_POSITION, card.style.position)
    card.style.position = 'relative'
  }
  card.setAttribute(STYLED_ATTR, 'dimmed')
  upsertBadge(card, label, badgeFontSize)
}

function applyHidden(card: HTMLElement): void {
  rememberStyle(card)
  card.style.opacity = card.getAttribute(PREV_OPACITY) ?? ''
  card.style.display = 'none'
  card.setAttribute(STYLED_ATTR, 'hidden')
  removeBadge(card)
}

function rememberStyle(card: HTMLElement): void {
  remember(card, PREV_OPACITY, card.style.opacity)
  remember(card, PREV_DISPLAY, card.style.display)
}

function remember(card: HTMLElement, attribute: string, value: string): void {
  if (!card.hasAttribute(attribute)) card.setAttribute(attribute, value)
}

function restoreElement(card: HTMLElement): void {
  if (card.hasAttribute(PREV_OPACITY)) {
    card.style.opacity = card.getAttribute(PREV_OPACITY) ?? ''
    card.removeAttribute(PREV_OPACITY)
  }
  if (card.hasAttribute(PREV_DISPLAY)) {
    card.style.display = card.getAttribute(PREV_DISPLAY) ?? ''
    card.removeAttribute(PREV_DISPLAY)
  }
  if (card.hasAttribute(PREV_POSITION)) {
    card.style.position = card.getAttribute(PREV_POSITION) ?? ''
    card.removeAttribute(PREV_POSITION)
  }
  card.removeAttribute(STYLED_ATTR)
  removeBadge(card)
}

function upsertBadge(card: HTMLElement, label: string, badgeFontSize: number): void {
  const existing = findBadge(card)
  if (existing) {
    existing.textContent = label
    existing.style.font = `${badgeFontSize}px/1.2 system-ui,sans-serif`
    return
  }
  const badge = document.createElement('span')
  badge.setAttribute(EXTENSION_UI_ATTR, 'badge')
  badge.textContent = label
  badge.style.cssText = [
    'position:absolute',
    'top:6px',
    'right:6px',
    'z-index:2147483646',
    'padding:2px 6px',
    'border-radius:999px',
    'background:#b45309',
    'color:#fff',
    `font:${badgeFontSize}px/1.2 system-ui,sans-serif`,
    'pointer-events:none',
  ].join(';')
  card.append(badge)
}

function removeBadge(card: HTMLElement): void {
  findBadge(card)?.remove()
}

function findBadge(card: HTMLElement): HTMLElement | null {
  for (const child of card.children) {
    if (child.getAttribute(EXTENSION_UI_ATTR) === 'badge' && child instanceof HTMLElement) return child
  }
  return null
}

const BANNER_STYLE = `
  :host { all: initial; }
  .panel {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    align-items: center;
    box-sizing: border-box;
    margin: 0;
    padding: 10px 14px;
    background: #0f766e;
    color: #f8fffd;
    font: 13px/1.45 "PingFang TC", "Noto Sans TC", system-ui, sans-serif;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.18);
  }
  .platform { margin: 0; font-weight: 700; font-size: 0.92em; }
  .summary { margin: 0; flex: 1 1 240px; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  button {
    border: 0;
    border-radius: 999px;
    padding: 6px 10px;
    background: #ecfdf5;
    color: #115e59;
    font: 0.92em/1.45 inherit;
    cursor: pointer;
  }
  button[aria-pressed="true"] { background: #134e4a; color: #ecfdf5; }
`
