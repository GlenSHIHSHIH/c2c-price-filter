import './popup.css'
import { isRtl, t, type LocaleId } from '../i18n'
import type { FilterConfig, RuntimeMessage } from '../types'
import { mountSettingsForm } from '../ui/settingsForm'

/** Popup 進入點。 */
export function startPopup(root: HTMLElement): void {
  mountSettingsForm(root, {
    onLocaleChange: applyDocumentLocale,
    onFontSizeChange: (fontSize) => {
      document.body.style.fontSize = `${fontSize}px`
    },
    onSaved: syncActiveTab,
  })
}

function applyDocumentLocale(locale: LocaleId): void {
  document.documentElement.lang = locale
  document.documentElement.dir = isRtl(locale) ? 'rtl' : 'ltr'
  document.title = t(locale, 'appTitle')
}

async function syncActiveTab(config: FilterConfig): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.tabs?.query || !chrome.tabs.sendMessage) return
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true })
    const tabId = tabs.at(0)?.id
    if (tabId === undefined) return
    const message: RuntimeMessage = { type: 'sync_config', config }
    await chrome.tabs.sendMessage(tabId, message)
  } catch {
    // 目前分頁不是支援的網站，或尚未注入 content script。
  }
}

const popupRoot = document.querySelector<HTMLElement>('#app')
if (popupRoot) startPopup(popupRoot)
