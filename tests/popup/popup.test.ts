import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '../../src/i18n'
import { DEFAULT_FILTER_CONFIG } from '../../src/storage/config'
import { startPopup } from '../../src/popup/popup'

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
  const sendMessage = vi.fn(async () => undefined)

  vi.stubGlobal('chrome', {
    i18n: {
      getUILanguage: () => uiLanguage,
    },
    runtime: {
      getManifest: () => ({ version: '0.1.0' }),
    },
    tabs: {
      query: vi.fn(async () => [{ id: 42 }]),
      sendMessage,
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

  return { data, sendMessage }
}

async function flushMicrotasks(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('startPopup i18n & controls', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    document.documentElement.lang = ''
    document.documentElement.dir = ''
    document.title = ''
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('預設以解析語系（英文）渲染介面、提示文字與語言下拉選單', async () => {
    setupChromeStub(undefined, 'en-US')
    const root = document.createElement('main')
    document.body.append(root)

    startPopup(root)
    await flushMicrotasks()

    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.title).toBe(t('en', 'appTitle'))
    expect(root.querySelector('h1')?.textContent).toBe(t('en', 'appTitle'))
    expect(root.querySelector('.header p')?.textContent).toBe(t('en', 'popupSubtitle'))

    const select = root.querySelector<HTMLSelectElement>('select[name="locale"]')
    expect(select?.value).toBe('auto')
    expect(select?.options.length).toBe(11)
    expect(select?.options[0]?.textContent).toBe(t('en', 'languageAuto'))

    const hints = [...root.querySelectorAll('.hint')].map((el) => el.textContent)
    expect(hints).toContain(t('en', 'languageHint'))
    expect(hints).toContain(t('en', 'enableFilterHint'))
    expect(hints).toContain(t('en', 'displayModeHint'))
    expect(hints).toContain(t('en', 'minPriceHint'))
    expect(hints).toContain(t('en', 'iqrOutlierHint'))
    expect(hints).toContain(t('en', 'platformsHint'))
    expect(root.querySelector('[data-action="reset"]')?.textContent).toBe(t('en', 'resetDefaults'))
    expect(root.querySelector('[data-action="check-update"]')?.textContent).toBe(t('en', 'checkUpdate'))
    expect(root.querySelector('.support-link')?.textContent).toBe(t('en', 'supportButton'))
  })

  it('載入已儲存的 zh-TW 設定時立即切換為繁體中文', async () => {
    setupChromeStub({ ...DEFAULT_FILTER_CONFIG, locale: 'zh-TW', minPrice: 250 }, 'en-US')
    const root = document.createElement('main')
    document.body.append(root)

    startPopup(root)
    await flushMicrotasks()

    expect(document.documentElement.lang).toBe('zh-TW')
    expect(document.documentElement.dir).toBe('ltr')
    expect(document.title).toBe(t('zh-TW', 'appTitle'))
    expect(root.querySelector('h1')?.textContent).toBe(t('zh-TW', 'appTitle'))
    expect(root.querySelector<HTMLSelectElement>('select[name="locale"]')?.value).toBe('zh-TW')
    expect(root.querySelector<HTMLInputElement>('input[name="minPrice"]')?.value).toBe('250')
  })

  it('切換語言選單為阿拉伯文時立即重繪並啟用 RTL，重設後切回解析語系', async () => {
    const { sendMessage } = setupChromeStub({ ...DEFAULT_FILTER_CONFIG, minPrice: 120 }, 'en-US')
    const root = document.createElement('main')
    document.body.append(root)

    startPopup(root)
    await flushMicrotasks()

    const select = root.querySelector<HTMLSelectElement>('select[name="locale"]')
    if (!select) throw new Error('找不到語系選單')
    select.value = 'ar'
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await flushMicrotasks()

    expect(document.documentElement.lang).toBe('ar')
    expect(document.documentElement.dir).toBe('rtl')
    expect(document.title).toBe(t('ar', 'appTitle'))
    expect(root.querySelector('h1')?.textContent).toBe(t('ar', 'appTitle'))
    expect(root.querySelector<HTMLSelectElement>('select[name="locale"]')?.value).toBe('ar')
    expect(root.querySelector<HTMLInputElement>('input[name="minPrice"]')?.value).toBe('120')
    expect(sendMessage).toHaveBeenCalledWith(42, {
      type: 'sync_config',
      config: expect.objectContaining({ locale: 'ar', minPrice: 120 }),
    })

    const resetBtn = root.querySelector<HTMLButtonElement>('[data-action="reset"]')
    resetBtn?.click()
    await flushMicrotasks()

    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')
    expect(root.querySelector<HTMLSelectElement>('select[name="locale"]')?.value).toBe('auto')
    expect(root.querySelector<HTMLInputElement>('input[name="minPrice"]')?.value).toBe(
      String(DEFAULT_FILTER_CONFIG.minPrice),
    )
  })

  it('更新檢查錯誤代碼依目前語系顯示對應訊息與連結', async () => {
    setupChromeStub({ ...DEFAULT_FILTER_CONFIG, locale: 'ja' }, 'en-US')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('fail', { status: 503 })),
    )

    const root = document.createElement('main')
    document.body.append(root)
    startPopup(root)
    await flushMicrotasks()

    const checkBtn = root.querySelector<HTMLButtonElement>('[data-action="check-update"]')
    checkBtn?.click()
    await flushMicrotasks()

    const result = root.querySelector<HTMLParagraphElement>('.update-result')
    expect(result?.hidden).toBe(false)
    expect(result?.textContent).toContain(t('ja', 'updateErrorHttp', { status: 503 }))
    expect(result?.querySelector('a')?.textContent).toBe(t('ja', 'updateReleasesLink'))
  })

  it('渲染 platformCoupang 核取方塊並持久化切換狀態', async () => {
    const { data, sendMessage } = setupChromeStub(undefined, 'zh-TW')
    const root = document.createElement('main')
    document.body.append(root)

    startPopup(root)
    await flushMicrotasks()

    const coupangCheckbox = root.querySelector<HTMLInputElement>('input[name="platformCoupang"]')
    expect(coupangCheckbox).not.toBeNull()
    expect(coupangCheckbox?.checked).toBe(true)
    expect(coupangCheckbox?.closest('label')?.textContent).toBe(t('zh-TW', 'platformCoupang'))

    if (!coupangCheckbox) throw new Error('找不到 platformCoupang 核取方塊')
    coupangCheckbox.checked = false
    coupangCheckbox.dispatchEvent(new Event('change', { bubbles: true }))
    await flushMicrotasks()

    const stored = data.get('c2cPriceFilterConfig') as { platforms?: { coupang?: boolean } } | undefined
    expect(stored?.platforms?.coupang).toBe(false)
    expect(sendMessage).toHaveBeenCalledWith(42, {
      type: 'sync_config',
      config: expect.objectContaining({
        platforms: expect.objectContaining({ coupang: false }),
      }),
    })
  })
})
