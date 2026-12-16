import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearAllEffects } from '../../src/content/renderer'
import { closeSettingsModal, openSettingsModal } from '../../src/content/settingsModal'
import { t } from '../../src/i18n'
import { DEFAULT_FILTER_CONFIG } from '../../src/storage/config'

interface StorageChange {
  oldValue?: unknown
  newValue?: unknown
}

function setupChromeStub(initialConfig?: Record<string, unknown>, uiLanguage = 'en-US') {
  const data = new Map<string, unknown>()
  if (initialConfig !== undefined) {
    data.set('c2cPriceFilterConfig', initialConfig)
  }
  const listeners = new Set<(changes: Record<string, StorageChange>, areaName: string) => void>()

  vi.stubGlobal('chrome', {
    i18n: {
      getUILanguage: () => uiLanguage,
    },
    runtime: {
      getManifest: () => ({ version: '0.2.0' }),
    },
    storage: {
      sync: {
        async get(key: string) {
          return data.has(key) ? { [key]: data.get(key) } : {}
        },
        async set(items: Record<string, unknown>) {
          const changes: Record<string, StorageChange> = {}
          for (const [key, value] of Object.entries(items)) {
            changes[key] = { oldValue: data.get(key), newValue: value }
            data.set(key, value)
          }
          for (const listener of listeners) listener(changes, 'sync')
        },
      },
      onChanged: {
        addListener(listener: (changes: Record<string, StorageChange>, areaName: string) => void) {
          listeners.add(listener)
        },
        removeListener(listener: (changes: Record<string, StorageChange>, areaName: string) => void) {
          listeners.delete(listener)
        },
      },
    },
  })

  return { data }
}

async function flushMicrotasks(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

function getModalHost(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>('[data-c2c-pf-ui="settings-modal"]')
}

describe('settingsModal', () => {
  afterEach(() => {
    closeSettingsModal()
    document.body.innerHTML = ''
    document.documentElement.lang = ''
    document.documentElement.dir = ''
    document.title = ''
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('在 Shadow DOM 掛載設定表單與提示，重用單一宿主節點且不被 clearAllEffects 移除', async () => {
    setupChromeStub(undefined, 'en-US')

    openSettingsModal()
    openSettingsModal()
    await flushMicrotasks()

    const hosts = document.body.querySelectorAll('[data-c2c-pf-ui="settings-modal"]')
    expect(hosts).toHaveLength(1)

    const host = hosts[0]
    const shadow = host?.shadowRoot
    expect(shadow).not.toBeNull()

    const dialog = shadow?.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog?.getAttribute('aria-modal')).toBe('true')
    expect(dialog?.getAttribute('lang')).toBe('en')
    expect(dialog?.getAttribute('dir')).toBe('ltr')

    const closeBtn = shadow?.querySelector<HTMLButtonElement>('[data-c2c-action="close-settings"]')
    expect(closeBtn?.textContent).toBe('×')
    expect(closeBtn?.getAttribute('aria-label')).toBe(t('en', 'closeSettings'))

    expect(shadow?.querySelector('h1')?.textContent).toBe(t('en', 'appTitle'))
    expect(shadow?.querySelector('select[name="locale"]')).not.toBeNull()
    const hints = [...(shadow?.querySelectorAll('.hint') ?? [])].map((el) => el.textContent)
    expect(hints).toContain(t('en', 'languageHint'))
    expect(hints).toContain(t('en', 'enableFilterHint'))
    expect(hints).toContain(t('en', 'displayModeHint'))
    expect(hints).toContain(t('en', 'minPriceHint'))
    expect(hints).toContain(t('en', 'iqrOutlierHint'))
    expect(hints).toContain(t('en', 'platformsHint'))
    expect(shadow?.querySelector('[data-action="reset"]')?.textContent).toBe(t('en', 'resetDefaults'))
    expect(shadow?.querySelector('[data-action="check-update"]')?.textContent).toBe(t('en', 'checkUpdate'))
    expect(shadow?.querySelector('.support-link')?.textContent).toBe(t('en', 'supportButton'))

    clearAllEffects(document)
    expect(getModalHost()).toBe(host)
  })

  it('切換為阿拉伯文時僅在彈窗容器更新 dir="rtl"，不更動原頁面 html 屬性，並通知 onConfigSaved', async () => {
    setupChromeStub({ ...DEFAULT_FILTER_CONFIG }, 'en-US')
    document.documentElement.lang = 'zh-TW'
    document.documentElement.dir = 'ltr'
    document.title = '拍賣搜尋頁'

    const onConfigSaved = vi.fn()
    openSettingsModal({ onConfigSaved })
    await flushMicrotasks()

    const shadow = getModalHost()?.shadowRoot
    const select = shadow?.querySelector<HTMLSelectElement>('select[name="locale"]')
    if (!select) throw new Error('找不到語系選單')
    select.value = 'ar'
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await flushMicrotasks()

    const dialog = shadow?.querySelector<HTMLElement>('[role="dialog"]')
    expect(dialog?.getAttribute('lang')).toBe('ar')
    expect(dialog?.getAttribute('dir')).toBe('rtl')
    expect(shadow?.querySelector('h1')?.textContent).toBe(t('ar', 'appTitle'))
    expect(shadow?.querySelector('[data-c2c-action="close-settings"]')?.getAttribute('aria-label')).toBe(
      t('ar', 'closeSettings'),
    )
    expect(document.documentElement.lang).toBe('zh-TW')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.title).toBe('拍賣搜尋頁')
    expect(onConfigSaved).toHaveBeenCalledWith(expect.objectContaining({ locale: 'ar' }))
  })

  it('變更數值欄位時持久化並呼叫 onConfigSaved', async () => {
    const { data } = setupChromeStub({ ...DEFAULT_FILTER_CONFIG }, 'zh-TW')
    const onConfigSaved = vi.fn()

    openSettingsModal({ onConfigSaved })
    await flushMicrotasks()

    const shadow = getModalHost()?.shadowRoot
    const minPriceInput = shadow?.querySelector<HTMLInputElement>('input[name="minPrice"]')
    if (!minPriceInput) throw new Error('找不到 minPrice 輸入框')
    minPriceInput.value = '500'
    minPriceInput.dispatchEvent(new Event('change', { bubbles: true }))
    await flushMicrotasks()

    expect(onConfigSaved).toHaveBeenCalledWith(expect.objectContaining({ minPrice: 500 }))
    const stored = data.get('c2cPriceFilterConfig') as { minPrice?: number } | undefined
    expect(stored?.minPrice).toBe(500)
  })

  it('點擊 × 按鈕、點擊背景遮罩或按下 Escape 時關閉並移除宿主節點與 keydown 監聽器', async () => {
    setupChromeStub(undefined, 'en-US')
    const addSpy = vi.spyOn(document, 'addEventListener')
    const removeSpy = vi.spyOn(document, 'removeEventListener')

    // 1. 點擊 × 關閉按鈕
    openSettingsModal()
    await flushMicrotasks()
    const keydownHandler1 = addSpy.mock.calls.find(([type]) => type === 'keydown')?.[1]
    expect(typeof keydownHandler1).toBe('function')

    getModalHost()?.shadowRoot?.querySelector<HTMLButtonElement>('[data-c2c-action="close-settings"]')?.click()
    expect(getModalHost()).toBeNull()
    expect(removeSpy).toHaveBeenCalledWith('keydown', keydownHandler1)

    // 2. 點擊內容卡片不關閉，點擊 backdrop 才關閉
    addSpy.mockClear()
    removeSpy.mockClear()
    openSettingsModal()
    await flushMicrotasks()
    const keydownHandler2 = addSpy.mock.calls.find(([type]) => type === 'keydown')?.[1]
    const shadow2 = getModalHost()?.shadowRoot
    shadow2?.querySelector<HTMLElement>('[role="dialog"]')?.click()
    expect(getModalHost()).not.toBeNull()

    shadow2?.querySelector<HTMLElement>('.backdrop')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(getModalHost()).toBeNull()
    expect(removeSpy).toHaveBeenCalledWith('keydown', keydownHandler2)

    // 3. 按下非 Escape 鍵不關閉，按下 Escape 關閉並卸除監聽器
    addSpy.mockClear()
    removeSpy.mockClear()
    openSettingsModal()
    await flushMicrotasks()
    const keydownHandler3 = addSpy.mock.calls.find(([type]) => type === 'keydown')?.[1]

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(getModalHost()).not.toBeNull()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(getModalHost()).toBeNull()
    expect(removeSpy).toHaveBeenCalledWith('keydown', keydownHandler3)
  })
})
