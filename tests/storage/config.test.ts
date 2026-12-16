import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_FILTER_CONFIG,
  loadFilterConfig,
  normalizeFilterConfig,
  saveFilterConfig,
  subscribeFilterConfig,
} from '../../src/storage/config'

interface StorageChange {
  oldValue?: unknown
  newValue?: unknown
}

describe('filter config storage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('在 Chrome storage 讀寫、消毒邊界，並可取消訂閱', async () => {
    const data = new Map<string, unknown>()
    const listeners = new Set<(changes: Record<string, StorageChange>, areaName: string) => void>()
    vi.stubGlobal('chrome', {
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

    await expect(loadFilterConfig()).resolves.toEqual(DEFAULT_FILTER_CONFIG)

    const seen: unknown[] = []
    const unsubscribe = subscribeFilterConfig((config) => {
      seen.push(config)
    })
    const saved = await saveFilterConfig({
      minPrice: -8,
      maxPrice: 5,
      displayMode: 'hidden',
      platforms: { carousell: false, shopee: true, facebook_marketplace: true, coupang: false },
    })

    expect(saved.minPrice).toBe(0)
    expect(saved.maxPrice).toBe(5)
    expect(saved.displayMode).toBe('hidden')
    expect(saved.platforms.carousell).toBe(false)
    expect(saved.platforms.shopee).toBe(true)
    expect(saved.platforms.coupang).toBe(false)
    expect(saved.locale).toBe('auto')
    expect(saved.fontSize).toBe(13)
    await expect(loadFilterConfig()).resolves.toEqual(saved)
    expect(seen).toEqual([saved])

    const localeSaved = await saveFilterConfig({ locale: 'pt-BR' })
    expect(localeSaved.locale).toBe('pt-BR')
    await expect(loadFilterConfig()).resolves.toEqual(localeSaved)

    unsubscribe()
    expect(listeners.size).toBe(0)
    await saveFilterConfig({ enabled: false })
    expect(seen).toEqual([saved, localeSaved])
  })

  it('沒有 Chrome API 時改用記憶體，且非法輸入會回到預設', async () => {
    vi.stubGlobal('chrome', undefined)
    const saved = await saveFilterConfig({ maxListingsPerSeller: 1, soldMaxDays: 9, locale: 'ja' })
    await expect(loadFilterConfig()).resolves.toMatchObject({ maxListingsPerSeller: 1, soldMaxDays: 9, locale: 'ja' })

    const normalized = normalizeFilterConfig({
      displayMode: 'nope',
      minPrice: '12.6',
      maxPrice: 3,
      fontSize: 25,
      locale: 'xx-INVALID',
      platforms: { shopee: false },
    })
    expect(normalized.displayMode).toBe('dimmed')
    expect(normalized.minPrice).toBe(13)
    expect(normalized.maxPrice).toBe(13)
    expect(normalized.fontSize).toBe(20)
    expect(normalized.locale).toBe('auto')
    expect(normalized.platforms).toEqual({
      carousell: true,
      shopee: false,
      facebook_marketplace: true,
      coupang: true,
    })
    expect(DEFAULT_FILTER_CONFIG.platforms.coupang).toBe(true)
    expect(saved.maxListingsPerSeller).toBe(1)
    expect(DEFAULT_FILTER_CONFIG.locale).toBe('auto')
  })
})
