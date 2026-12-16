import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  LOCALE_NATIVE_NAMES,
  SUPPORTED_LOCALES,
  isRtl,
  platformDisplayName,
  resolveLocale,
  t,
  type LocaleId,
} from '../../src/i18n'
import { MESSAGES, type MessageKey } from '../../src/i18n/messages'

const PROJECT_ROOT = resolve(import.meta.dirname, '../..')

const CHROME_LOCALE_DIRS = ['en', 'zh_TW', 'zh_CN', 'es', 'hi', 'ar', 'pt_BR', 'fr', 'ru', 'ja'] as const

function extractPlaceholders(template: string): string[] {
  const names = new Set<string>()
  for (const match of template.matchAll(/\{(\w+)\}/g)) {
    if (match[1]) names.add(match[1])
  }
  return [...names].sort()
}

describe('i18n messages & helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('涵蓋全部 10 個語系，每個鍵皆非空且佔位符集合與英文一致', () => {
    expect(SUPPORTED_LOCALES).toHaveLength(10)
    const englishKeys = Object.keys(MESSAGES.en) as MessageKey[]
    expect(englishKeys.length).toBeGreaterThan(0)

    for (const locale of SUPPORTED_LOCALES) {
      expect(LOCALE_NATIVE_NAMES[locale].trim().length).toBeGreaterThan(0)
      const dict = MESSAGES[locale]
      expect(Object.keys(dict).sort()).toEqual([...englishKeys].sort())

      for (const key of englishKeys) {
        const value = dict[key]
        expect(typeof value, `${locale}.${key} 應為字串`).toBe('string')
        expect(value.trim().length, `${locale}.${key} 不可為空白`).toBeGreaterThan(0)
        expect(extractPlaceholders(value), `${locale}.${key} 佔位符不符`).toEqual(
          extractPlaceholders(MESSAGES.en[key]),
        )
      }
    }
  })

  it.each([
    ['zh-TW', 'zh-TW'],
    ['zh-HK', 'zh-TW'],
    ['zh-MO', 'zh-TW'],
    ['zh-Hant', 'zh-TW'],
    ['zh_Hant_TW', 'zh-TW'],
    ['zh', 'zh-CN'],
    ['zh-CN', 'zh-CN'],
    ['zh-SG', 'zh-CN'],
    ['zh-Hans', 'zh-CN'],
    ['pt', 'pt-BR'],
    ['pt-PT', 'pt-BR'],
    ['pt-BR', 'pt-BR'],
    ['es-MX', 'es'],
    ['hi-IN', 'hi'],
    ['ar-SA', 'ar'],
    ['fr-CA', 'fr'],
    ['ru-RU', 'ru'],
    ['ja-JP', 'ja'],
    ['ko-KR', 'en'],
    ['', 'en'],
  ] as const)('resolveLocale("auto", %s) -> %s', (uiLanguage, expected) => {
    expect(resolveLocale('auto', uiLanguage)).toBe(expected)
  })

  it('resolveLocale 優先採用明確指定語系，auto 時使用 chrome.i18n.getUILanguage', () => {
    vi.stubGlobal('chrome', {
      i18n: {
        getUILanguage: () => 'ja-JP',
      },
    })
    expect(resolveLocale('auto')).toBe('ja')
    expect(resolveLocale('pt-BR')).toBe('pt-BR')
    expect(resolveLocale('zh-TW')).toBe('zh-TW')
  })

  it('t() 正確代入佔位符與保留未提供參數', () => {
    expect(t('en', 'updateUpToDate', { version: 'v0.1.0' })).toBe('You are on the latest version (v0.1.0).')
    expect(t('zh-TW', 'reasonSellerSpam', { n: 4 })).toBe('洗版 #4')
    expect(t('en', 'updateErrorHttp', { status: 503 })).toBe('Could not fetch the latest version (HTTP 503).')
    expect(t('en', 'updateUpToDate')).toBe('You are on the latest version ({version}).')
  })

  it('isRtl 僅對阿拉伯文回傳 true', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(isRtl(locale)).toBe(locale === 'ar')
    }
  })

  it('platformDisplayName 依語系回傳平台名稱', () => {
    const cases: readonly [LocaleId, 'carousell' | 'coupang', string][] = [
      ['zh-TW', 'carousell', '旋轉拍賣'],
      ['en', 'carousell', 'Carousell'],
      ['zh-TW', 'coupang', 'Coupang 酷澎'],
      ['en', 'coupang', 'Coupang'],
    ]
    for (const [locale, platform, expected] of cases) {
      expect(platformDisplayName(locale, platform)).toBe(expected)
    }
  })
})

describe('Chrome _locales 與 manifest.json', () => {
  it('10 個 Chrome 語系目錄皆有合法 messages.json 且描述不超過 132 字元', () => {
    for (const dir of CHROME_LOCALE_DIRS) {
      const filePath = resolve(PROJECT_ROOT, 'public/_locales', dir, 'messages.json')
      const raw = JSON.parse(readFileSync(filePath, 'utf8')) as Record<
        string,
        { message?: unknown; description?: unknown }
      >

      for (const key of ['extName', 'extDescription', 'actionTitle'] as const) {
        const entry = raw[key]
        expect(typeof entry?.message, `${dir}/${key}.message`).toBe('string')
        expect(String(entry?.message).trim().length, `${dir}/${key} 不可為空`).toBeGreaterThan(0)
      }

      const description = String(raw.extDescription?.message ?? '')
      expect(description.length, `${dir} extDescription 長度不可超過 132 字元`).toBeLessThanOrEqual(132)
    }
  })

  it('manifest.json 已設定 default_locale 與 __MSG_*__ 佔位符', () => {
    const manifest = JSON.parse(readFileSync(resolve(PROJECT_ROOT, 'public/manifest.json'), 'utf8')) as {
      default_locale?: string
      name?: string
      description?: string
      action?: { default_title?: string }
    }
    expect(manifest.default_locale).toBe('en')
    expect(manifest.name).toBe('__MSG_extName__')
    expect(manifest.description).toBe('__MSG_extDescription__')
    expect(manifest.action?.default_title).toBe('__MSG_actionTitle__')
  })
})
