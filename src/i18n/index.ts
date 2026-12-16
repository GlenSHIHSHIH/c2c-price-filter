import type { PlatformId } from '../types'
import { MESSAGES, type LocaleId, type MessageKey } from './messages'

export type { LocaleId, MessageKey, Messages } from './messages'

/** 使用者語系偏好；auto 代表跟隨瀏覽器介面語言 */
export type LocalePreference = 'auto' | LocaleId

/** 支援語系，順序即 Popup 下拉選單順序 */
export const SUPPORTED_LOCALES: readonly LocaleId[] = ['en', 'zh-TW', 'zh-CN', 'es', 'hi', 'ar', 'pt-BR', 'fr', 'ru', 'ja']

/** 各語系以自身語言書寫的名稱 */
export const LOCALE_NATIVE_NAMES: Readonly<Record<LocaleId, string>> = {
  en: 'English',
  'zh-TW': '繁體中文',
  'zh-CN': '简体中文',
  es: 'Español',
  hi: 'हिन्दी',
  ar: 'العربية',
  'pt-BR': 'Português (Brasil)',
  fr: 'Français',
  ru: 'Русский',
  ja: '日本語',
}

const FALLBACK_LOCALE: LocaleId = 'en'
const RTL_LOCALES: ReadonlySet<LocaleId> = new Set<LocaleId>(['ar'])
const TRADITIONAL_CHINESE_REGIONS = new Set(['tw', 'hk', 'mo'])

/** 判斷任意值是否為支援的語系識別碼 */
export function isLocaleId(value: unknown): value is LocaleId {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

/** 判斷任意值是否為合法語系偏好 */
export function isLocalePreference(value: unknown): value is LocalePreference {
  return value === 'auto' || isLocaleId(value)
}

/**
 * 將語系偏好解析成實際語系。
 * auto 時優先採用傳入的 uiLanguage，其次為 chrome.i18n.getUILanguage()、navigator.language，最後回退英文。
 */
export function resolveLocale(pref: LocalePreference, uiLanguage?: string): LocaleId {
  if (pref !== 'auto' && isLocaleId(pref)) return pref
  return matchLanguageTag(uiLanguage ?? detectUiLanguage())
}

/** 取得翻譯字串並代入 {name} 佔位符；缺字時回退英文，再回退鍵名 */
export function t(locale: LocaleId, key: MessageKey, params?: Readonly<Record<string, string | number>>): string {
  const template = MESSAGES[locale]?.[key] ?? MESSAGES[FALLBACK_LOCALE][key] ?? key
  if (params === undefined) return template
  return template.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : placeholder,
  )
}

/** 語系是否為由右至左書寫 */
export function isRtl(locale: LocaleId): boolean {
  return RTL_LOCALES.has(locale)
}

/** 各平台名稱對應的翻譯鍵 */
export const PLATFORM_NAME_KEYS: Readonly<Record<PlatformId, MessageKey>> = {
  carousell: 'platformCarousell',
  shopee: 'platformShopee',
  facebook_marketplace: 'platformFacebook',
  coupang: 'platformCoupang',
}

/** 取得平台在指定語系下的顯示名稱 */
export function platformDisplayName(locale: LocaleId, platformId: PlatformId): string {
  return t(locale, PLATFORM_NAME_KEYS[platformId])
}

function detectUiLanguage(): string {
  try {
    const fromChrome = typeof chrome !== 'undefined' ? chrome.i18n?.getUILanguage?.() : undefined
    if (typeof fromChrome === 'string' && fromChrome !== '') return fromChrome
  } catch {
    // chrome.i18n 在測試或非擴充功能環境可能不可用。
  }
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string' && navigator.language !== '') {
    return navigator.language
  }
  return FALLBACK_LOCALE
}

function matchLanguageTag(tag: string): LocaleId {
  const parts = tag.trim().replace(/_/g, '-').toLowerCase().split('-').filter(Boolean)
  const base = parts[0]
  if (base === undefined) return FALLBACK_LOCALE
  const subtags = parts.slice(1)

  if (base === 'zh') {
    if (subtags.includes('hant')) return 'zh-TW'
    if (subtags.includes('hans')) return 'zh-CN'
    return subtags.some((subtag) => TRADITIONAL_CHINESE_REGIONS.has(subtag)) ? 'zh-TW' : 'zh-CN'
  }
  if (base === 'pt') return 'pt-BR'
  return isLocaleId(base) ? base : FALLBACK_LOCALE
}
