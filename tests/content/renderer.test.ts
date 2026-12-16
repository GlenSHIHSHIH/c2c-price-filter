import { describe, expect, it, vi } from 'vitest'
import { applyCardEffects, clearAllEffects, renderBanner } from '../../src/content/renderer'
import type { FilteredListing, PriceStats } from '../../src/types'
import { testConfig, testListing } from '../helpers/listing'

const stats: PriceStats = {
  totalCount: 6,
  validCount: 4,
  filteredCount: 2,
  averagePrice: 1500,
  medianPrice: 1200,
  minValidPrice: 100,
  maxValidPrice: 2000,
  p25Price: 500,
  p75Price: 1800,
  breakdown: { priceAnomaly: 1, soldStale: 1, sellerSpam: 0 },
}

function filteredListing(label: string, code: FilteredListing['reasons'][number]['code'] = 'price_placeholder'): FilteredListing {
  const element = document.createElement('article')
  element.textContent = '商品'
  document.body.append(element)
  return {
    item: testListing({ id: label, element, price: 99999 }),
    isFiltered: true,
    reasons: [{ code, label }],
    sellerOccurrence: 4,
  }
}

describe('renderBanner', () => {
  it('在 Shadow DOM 顯示統計、平台名稱與三個操作按鈕', () => {
    document.body.innerHTML = '<div id="mount"></div>'
    const mount = document.querySelector<HTMLElement>('#mount')
    if (!mount) throw new Error('缺少掛載點')
    const onToggleDisplayMode = vi.fn()
    const onToggleShowAll = vi.fn()
    const onOpenSettings = vi.fn()

    renderBanner({
      mountTarget: mount,
      stats,
      config: testConfig({ locale: 'zh-TW' }),
      platformName: '旋轉拍賣',
      showAll: false,
      onToggleDisplayMode,
      onToggleShowAll,
      onOpenSettings,
    })
    renderBanner({
      mountTarget: mount,
      stats,
      config: testConfig({ locale: 'zh-TW' }),
      platformName: '旋轉拍賣',
      showAll: true,
      onToggleDisplayMode,
      onToggleShowAll,
      onOpenSettings,
    })

    const hosts = mount.querySelectorAll('[data-c2c-pf-ui="banner"]')
    expect(hosts).toHaveLength(1)
    const shadow = hosts[0]?.shadowRoot
    expect(shadow?.querySelector('.platform')?.textContent).toBe('旋轉拍賣')
    expect(shadow?.querySelector('.summary')?.textContent).toBe(
      '目前有效二手均價：$1,500｜中位數：$1,200（有效 4 筆｜已自動過濾 2 筆：假價格 1 / 已售 1 / 洗版 0）',
    )
    expect(shadow?.querySelector('[data-c2c-action="open-settings"]')?.textContent).toBe('設定')
    shadow?.querySelector<HTMLButtonElement>('[data-c2c-action="toggle-display-mode"]')?.click()
    shadow?.querySelector<HTMLButtonElement>('[data-c2c-action="toggle-show-all"]')?.click()
    shadow?.querySelector<HTMLButtonElement>('[data-c2c-action="open-settings"]')?.click()
    expect(onToggleDisplayMode).toHaveBeenCalledOnce()
    expect(onToggleShowAll).toHaveBeenCalledOnce()
    expect(onOpenSettings).toHaveBeenCalledOnce()
    expect(shadow?.querySelector('[data-c2c-action="toggle-show-all"]')?.textContent).toBe('恢復過濾')
  })

  it('支援英文與阿拉伯文（RTL）橫幅呈現', () => {
    document.body.innerHTML = '<div id="mount"></div>'
    const mount = document.querySelector<HTMLElement>('#mount')
    if (!mount) throw new Error('缺少掛載點')

    renderBanner({
      mountTarget: mount,
      stats,
      config: testConfig({ locale: 'en' }),
      platformName: 'Carousell',
      showAll: false,
    })
    const enPanel = mount.querySelector('[data-c2c-pf-ui="banner"]')?.shadowRoot?.querySelector('.panel')
    expect(enPanel?.getAttribute('lang')).toBe('en')
    expect(enPanel?.getAttribute('dir')).toBe('ltr')
    expect(enPanel?.querySelector('.platform')?.textContent).toBe('Carousell')
    expect(enPanel?.querySelector('.summary')?.textContent).toBe(
      'Valid used-item average: $1,500 | Median: $1,200 (4 valid | 2 auto-filtered: price anomalies 1 / sold 1 / spam 0)',
    )
    expect(enPanel?.querySelector('[data-c2c-action="toggle-display-mode"]')?.textContent).toBe('Toggle dimmed/hidden')
    expect(enPanel?.querySelector('[data-c2c-action="toggle-show-all"]')?.textContent).toBe('Show all temporarily')
    expect(enPanel?.querySelector('[data-c2c-action="open-settings"]')?.textContent).toBe('Settings')

    renderBanner({
      mountTarget: mount,
      stats,
      config: testConfig({ locale: 'ar' }),
      platformName: 'Carousell',
      showAll: false,
    })
    const arPanel = mount.querySelector('[data-c2c-pf-ui="banner"]')?.shadowRoot?.querySelector('.panel')
    expect(arPanel?.getAttribute('lang')).toBe('ar')
    expect(arPanel?.getAttribute('dir')).toBe('rtl')
    expect(arPanel?.querySelector('[data-c2c-action="toggle-show-all"]')?.textContent).toBe('إظهار الكل مؤقتًا')
    expect(arPanel?.querySelector('[data-c2c-action="open-settings"]')?.textContent).toBe('الإعدادات')
  })
})

describe('applyCardEffects 與 clearAllEffects', () => {
  it('半透明時加上原因徽章，隱藏時收起卡片，清除後恢復原樣式與注入節點', () => {
    document.body.innerHTML = ''
    const dimmed = filteredListing('假價格')
    dimmed.item.element.style.opacity = '0.9'
    const spam = filteredListing('洗版 #4', 'seller_spam')
    const visible = {
      item: testListing({ id: 'keep', element: document.createElement('article') }),
      isFiltered: false,
      reasons: [],
      sellerOccurrence: 1,
    }
    document.body.append(visible.item.element)

    applyCardEffects({ listings: [dimmed, spam, visible], displayMode: 'dimmed', locale: 'zh-TW' })
    expect(dimmed.item.element.style.opacity).toBe('0.22')
    expect(dimmed.item.element.querySelector('[data-c2c-pf-ui="badge"]')?.textContent).toBe('假價格')
    expect(spam.item.element.querySelector('[data-c2c-pf-ui="badge"]')?.textContent).toBe('洗版 #4')
    expect(visible.item.element.querySelector('[data-c2c-pf-ui="badge"]')).toBeNull()

    const multiReason: FilteredListing = {
      item: testListing({ id: 'multi', element: document.createElement('article'), price: 99999 }),
      isFiltered: true,
      reasons: [
        { code: 'price_too_high', label: '價格過高' },
        { code: 'price_placeholder', label: '假價格' },
      ],
      sellerOccurrence: 1,
    }
    document.body.append(multiReason.item.element)
    applyCardEffects({ listings: [multiReason], displayMode: 'dimmed', locale: 'zh-TW' })
    expect(multiReason.item.element.querySelector('[data-c2c-pf-ui="badge"]')?.textContent).toBe('價格過高、假價格')
    applyCardEffects({ listings: [multiReason], displayMode: 'dimmed', locale: 'en' })
    expect(multiReason.item.element.querySelector('[data-c2c-pf-ui="badge"]')?.textContent).toBe('價格過高, 假價格')

    const hidden = filteredListing('已售出', 'sold_stale')
    hidden.item.element.style.display = 'flex'
    applyCardEffects({ listings: [hidden], displayMode: 'hidden' })
    expect(hidden.item.element.style.display).toBe('none')
    expect(hidden.item.element.querySelector('[data-c2c-pf-ui="badge"]')).toBeNull()

    const mount = document.createElement('div')
    document.body.append(mount)
    renderBanner({ mountTarget: mount, stats, config: testConfig({ locale: 'zh-TW' }) })
    expect(mount.querySelector('[data-c2c-pf-ui="banner"]')).not.toBeNull()

    clearAllEffects(document)
    expect(dimmed.item.element.style.opacity).toBe('0.9')
    expect(dimmed.item.element.querySelector('[data-c2c-pf-ui="badge"]')).toBeNull()
    expect(hidden.item.element.style.display).toBe('flex')
    expect(document.querySelector('[data-c2c-pf-ui="banner"]')).toBeNull()
    expect(document.querySelector('[data-c2c-pf-ui="badge"]')).toBeNull()
    expect(dimmed.item.element.hasAttribute('data-c2c-pf-styled')).toBe(false)
  })
})
