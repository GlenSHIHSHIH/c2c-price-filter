import { isRtl, t } from '../i18n'
import type { FilterConfig } from '../types'
import { mountSettingsForm } from '../ui/settingsForm'
import { EXTENSION_UI_ATTR } from './constants'

/** 頁面內設定視窗的開啟參數 */
export interface OpenSettingsModalOptions {
  /** 設定儲存完成後的回呼，通常用於立即重新套用頁面過濾 */
  readonly onConfigSaved?: (config: FilterConfig) => void
}

interface ActiveModalSession {
  readonly host: HTMLElement
  readonly disposeForm: () => void
  readonly onKeyDown: (event: KeyboardEvent) => void
  readonly previouslyFocused: HTMLElement | null
}

const MODAL_HOST_VALUE = 'settings-modal'

let activeSession: ActiveModalSession | null = null

/** 在頁面中開啟或重用單一 Shadow DOM 設定視窗。 */
export function openSettingsModal(options: OpenSettingsModalOptions = {}): void {
  const container = document.body
  if (!container) return

  const previouslyFocused =
    activeSession === null && document.activeElement instanceof HTMLElement ? document.activeElement : null

  if (activeSession) {
    activeSession.disposeForm()
    document.removeEventListener('keydown', activeSession.onKeyDown)
    activeSession = null
  }

  const existingHost = container.querySelector<HTMLElement>(`[${EXTENSION_UI_ATTR}="${MODAL_HOST_VALUE}"]`)
  const host = existingHost ?? createModalHost()
  if (!existingHost) {
    container.append(host)
  }

  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  shadow.replaceChildren()

  const style = document.createElement('style')
  style.textContent = MODAL_STYLE

  const backdrop = document.createElement('div')
  backdrop.className = 'backdrop'

  const modal = document.createElement('div')
  modal.className = 'modal'
  modal.setAttribute('role', 'dialog')
  modal.setAttribute('aria-modal', 'true')
  modal.tabIndex = -1

  const topbar = document.createElement('div')
  topbar.className = 'modal-topbar'

  const closeButton = document.createElement('button')
  closeButton.type = 'button'
  closeButton.className = 'close-button'
  closeButton.setAttribute('data-c2c-action', 'close-settings')
  closeButton.textContent = '×'

  const body = document.createElement('div')
  body.className = 'modal-body'

  topbar.append(closeButton)
  modal.append(topbar, body)
  backdrop.append(modal)
  shadow.append(style, backdrop)

  closeButton.addEventListener('click', () => {
    closeSettingsModal()
  })

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) {
      closeSettingsModal()
    }
  })

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    closeSettingsModal()
  }
  document.addEventListener('keydown', onKeyDown)

  const disposeForm = mountSettingsForm(body, {
    onLocaleChange: (locale) => {
      modal.lang = locale
      modal.dir = isRtl(locale) ? 'rtl' : 'ltr'
      modal.setAttribute('aria-label', t(locale, 'appTitle'))
      const closeLabel = t(locale, 'closeSettings')
      closeButton.setAttribute('aria-label', closeLabel)
      closeButton.title = closeLabel
    },
    onFontSizeChange: (fontSize) => {
      modal.style.fontSize = `${fontSize}px`
    },
    onSaved: (config) => {
      options.onConfigSaved?.(config)
    },
  })

  activeSession = {
    host,
    disposeForm,
    onKeyDown,
    previouslyFocused,
  }

  modal.focus({ preventScroll: true })
}

/** 關閉頁面內設定視窗，並清理鍵盤監聽器與宿主節點。 */
export function closeSettingsModal(): void {
  const session = activeSession
  activeSession = null
  if (session) {
    session.disposeForm()
    document.removeEventListener('keydown', session.onKeyDown)
    session.host.remove()
    if (
      session.previouslyFocused !== null &&
      session.previouslyFocused !== document.body &&
      session.previouslyFocused.isConnected
    ) {
      session.previouslyFocused.focus()
    }
    return
  }

  document.body?.querySelector(`[${EXTENSION_UI_ATTR}="${MODAL_HOST_VALUE}"]`)?.remove()
}

function createModalHost(): HTMLElement {
  const host = document.createElement('div')
  host.setAttribute(EXTENSION_UI_ATTR, MODAL_HOST_VALUE)
  return host
}

const MODAL_STYLE = `
  :host {
    all: initial;
    color-scheme: light;
  }

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(15, 23, 42, 0.45);
    font: 1em/1.45 "PingFang TC", "Noto Sans TC", system-ui, sans-serif;
    color: #132421;
  }

  .modal {
    width: min(92vw, clamp(520px, 40em, 700px));
    max-height: 85vh;
    overflow-y: auto;
    overscroll-behavior: contain;
    border: 1px solid #d5e4e0;
    border-radius: 14px;
    background: #f3f7f6;
    color: #132421;
    box-shadow: 0 20px 48px rgba(15, 23, 42, 0.28);
    text-align: start;
  }

  .modal:focus {
    outline: none;
  }

  .modal-topbar {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    justify-content: flex-end;
    align-items: center;
    padding: 8px 10px 0;
    background: #f3f7f6;
  }

  .close-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: #4d6661;
    font: inherit;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
  }

  .close-button:hover {
    background: #e1eeeb;
    color: #132421;
  }

  .settings {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0;
    padding: 4px 14px 14px;
  }

  .header {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 8px;
    border-bottom: 1px solid #d5e4e0;
  }

  h1,
  p,
  legend {
    margin: 0;
  }

  h1 {
    font-size: 1.23em;
    line-height: 1.3;
  }

  .header p,
  legend {
    color: #4d6661;
    font-size: 0.92em;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .hint {
    display: block;
    margin: 0;
    color: #56706b;
    font-size: 0.85em;
    line-height: 1.4;
  }

  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .grid > * {
    min-width: 0;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: #24403b;
  }

  .row {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 10px;
    border-radius: 10px;
    background: #fff;
  }

  .select-row select {
    flex: 1 1 auto;
    min-width: 0;
    max-width: 100%;
    border: 1px solid #c9dbd6;
    border-radius: 8px;
    padding: 6px 8px;
    background: #fff;
    color: inherit;
    font: inherit;
  }

  input[type='number'] {
    width: 100%;
    border: 1px solid #c9dbd6;
    border-radius: 8px;
    padding: 7px 8px;
    background: #fff;
    color: inherit;
    font: inherit;
  }

  input[type='checkbox'],
  input[type='radio'] {
    accent-color: #0f766e;
  }

  fieldset label:not(.row) {
    flex-direction: row;
    align-items: center;
    gap: 6px;
  }

  .reset {
    border: 0;
    border-radius: 999px;
    padding: 8px 12px;
    background: #0f766e;
    color: #f8fffd;
    font: inherit;
    cursor: pointer;
  }

  .reset:hover,
  button:focus-visible,
  input:focus-visible,
  select:focus-visible,
  .support-link:focus-visible,
  .update-link:focus-visible {
    outline: 2px solid #115e59;
    outline-offset: 2px;
  }

  .support {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border: 1px solid #d5e4e0;
    border-radius: 12px;
    background: linear-gradient(180deg, #ffffff 0%, #f4fbf8 100%);
  }

  .support p {
    color: #4d6661;
    font-size: 12px;
    line-height: 1.55;
  }

  .support-link {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    align-self: stretch;
    border-radius: 999px;
    padding: 8px 12px;
    background: #29abe0;
    color: #ffffff;
    font-weight: 600;
    line-height: 1.3;
    text-decoration: none;
  }

  .support-link:hover {
    background: #1499d3;
  }

  .support-link:active {
    background: #0e86bb;
  }

  .support-link svg {
    width: 16px;
    height: 16px;
    flex: none;
  }

  .range-control {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1 1 auto;
    min-width: 0;
  }

  .range-control input[type="range"] {
    flex: 1;
    min-width: 110px;
    accent-color: #0d8a72;
  }

  .range-value {
    font-weight: 600;
    color: #0d8a72;
    font-size: 0.92em;
    min-width: 36px;
    text-align: right;
  }
    flex: none;
    align-self: flex-start;
    margin-top: 2px;
    border-radius: 999px;
    padding: 2px 8px;
    background: #e7f5f2;
    color: #0f766e;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.6;
    white-space: nowrap;
  }

  .update-check {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .update-button {
    border: 1px solid #0f766e;
    border-radius: 999px;
    padding: 8px 12px;
    background: #fff;
    color: #0f766e;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .update-button:hover:not(:disabled) {
    background: #e7f5f2;
  }

  .update-button:disabled {
    cursor: wait;
    opacity: 0.65;
  }

  .update-result {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
    margin: 0;
    color: #24403b;
    font-size: 12px;
    line-height: 1.5;
  }

  .update-result[hidden] {
    display: none;
  }

  .update-link {
    color: #0f766e;
    font-weight: 600;
  }
`
