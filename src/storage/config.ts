import { isLocalePreference, type LocalePreference } from '../i18n'
import type { FilterConfig, FilterDisplayMode } from '../types'

const STORAGE_KEY = 'c2cPriceFilterConfig'

/** 過濾設定預設值。enabled 預設開啟，各平台預設套用，語系預設跟隨瀏覽器。 */
export const DEFAULT_FILTER_CONFIG: FilterConfig = {
  enabled: true,
  displayMode: 'dimmed',
  minPrice: 10,
  maxPrice: 99999,
  enableIqrOutlier: true,
  soldMaxDays: 3,
  filterSoldWithoutDate: true,
  maxListingsPerSeller: 3,
  fontSize: 13,
  platforms: {
    carousell: true,
    shopee: true,
    facebook_marketplace: true,
    coupang: true,
  },
  locale: 'auto',
}

let memoryConfig = cloneFilterConfig(DEFAULT_FILTER_CONFIG)
const memoryListeners = new Set<(config: FilterConfig) => void>()

/** 將未知輸入消毒成完整過濾設定，缺漏或越界時回退預設值。 */
export function normalizeFilterConfig(input: unknown): FilterConfig {
  const source = isRecord(input) ? input : {}
  const minPrice = readBoundedNumber(source.minPrice, DEFAULT_FILTER_CONFIG.minPrice, 0, 10_000_000)
  let maxPrice = readBoundedNumber(source.maxPrice, DEFAULT_FILTER_CONFIG.maxPrice, 0, 10_000_000)
  if (maxPrice < minPrice) maxPrice = minPrice
  const platformsInput = isRecord(source.platforms) ? source.platforms : {}

  return {
    enabled: readBoolean(source.enabled, DEFAULT_FILTER_CONFIG.enabled),
    displayMode: readDisplayMode(source.displayMode),
    minPrice,
    maxPrice,
    enableIqrOutlier: readBoolean(source.enableIqrOutlier, DEFAULT_FILTER_CONFIG.enableIqrOutlier),
    soldMaxDays: readBoundedNumber(source.soldMaxDays, DEFAULT_FILTER_CONFIG.soldMaxDays, 0, 3650),
    filterSoldWithoutDate: readBoolean(source.filterSoldWithoutDate, DEFAULT_FILTER_CONFIG.filterSoldWithoutDate),
    maxListingsPerSeller: readBoundedNumber(
      source.maxListingsPerSeller,
      DEFAULT_FILTER_CONFIG.maxListingsPerSeller,
      1,
      100,
    ),
    fontSize: readBoundedNumber(
      source.fontSize,
      DEFAULT_FILTER_CONFIG.fontSize,
      11,
      20,
    ),
    platforms: {
      carousell: readBoolean(platformsInput.carousell, DEFAULT_FILTER_CONFIG.platforms.carousell),
      shopee: readBoolean(platformsInput.shopee, DEFAULT_FILTER_CONFIG.platforms.shopee),
      facebook_marketplace: readBoolean(
        platformsInput.facebook_marketplace,
        DEFAULT_FILTER_CONFIG.platforms.facebook_marketplace,
      ),
      coupang: readBoolean(platformsInput.coupang, DEFAULT_FILTER_CONFIG.platforms.coupang),
    },
    locale: readLocale(source.locale),
  }
}

/** 讀取過濾設定；儲存區沒有資料時應回傳預設值。 */
export async function loadFilterConfig(): Promise<FilterConfig> {
  if (!hasChromeSync()) return cloneFilterConfig(memoryConfig)
  try {
    const stored = (await chrome.storage.sync.get(STORAGE_KEY)) as Record<string, unknown>
    const raw = stored[STORAGE_KEY]
    return raw === undefined ? cloneFilterConfig(DEFAULT_FILTER_CONFIG) : normalizeFilterConfig(raw)
  } catch {
    return cloneFilterConfig(memoryConfig)
  }
}

/** 合併部分設定後寫入，並回傳寫入後的完整設定。 */
export async function saveFilterConfig(patch: Partial<FilterConfig>): Promise<FilterConfig> {
  const current = await loadFilterConfig()
  const next = normalizeFilterConfig({
    ...current,
    ...patch,
    platforms: {
      ...current.platforms,
      ...(isRecord(patch.platforms) ? patch.platforms : {}),
    },
  })

  if (!hasChromeSync()) {
    memoryConfig = next
    notifyMemoryListeners(next)
    return cloneFilterConfig(next)
  }

  try {
    await chrome.storage.sync.set({ [STORAGE_KEY]: next })
    return cloneFilterConfig(next)
  } catch {
    memoryConfig = next
    notifyMemoryListeners(next)
    return cloneFilterConfig(next)
  }
}

/** 訂閱設定變更，回傳取消訂閱函式。 */
export function subscribeFilterConfig(listener: (config: FilterConfig) => void): () => void {
  if (!hasChromeSync()) {
    memoryListeners.add(listener)
    return () => {
      memoryListeners.delete(listener)
    }
  }

  const handler = (changes: Record<string, chrome.storage.StorageChange>, areaName: string): void => {
    if (areaName !== 'sync' || !Object.prototype.hasOwnProperty.call(changes, STORAGE_KEY)) return
    listener(normalizeFilterConfig(changes[STORAGE_KEY]?.newValue))
  }
  chrome.storage.onChanged.addListener(handler)
  return () => {
    chrome.storage.onChanged.removeListener(handler)
  }
}

function notifyMemoryListeners(config: FilterConfig): void {
  for (const listener of memoryListeners) listener(cloneFilterConfig(config))
}

function hasChromeSync(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.sync) && Boolean(chrome.storage.onChanged)
}

function cloneFilterConfig(config: FilterConfig): FilterConfig {
  return {
    ...config,
    platforms: { ...config.platforms },
  }
}

function readDisplayMode(value: unknown): FilterDisplayMode {
  return value === 'hidden' || value === 'dimmed' ? value : DEFAULT_FILTER_CONFIG.displayMode
}

function readLocale(value: unknown): LocalePreference {
  return isLocalePreference(value) ? value : DEFAULT_FILTER_CONFIG.locale
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function readBoundedNumber(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, Math.round(parsed)))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
