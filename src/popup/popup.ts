import './popup.css'
import {
  DEFAULT_FILTER_CONFIG,
  loadFilterConfig,
  normalizeFilterConfig,
  saveFilterConfig,
} from '../storage/config'
import type { FilterConfig, PlatformId, RuntimeMessage } from '../types'
import { checkLatestRelease, type UpdateCheckResult } from '../core/versionCheck'

const PLATFORM_FIELDS: readonly { readonly id: PlatformId; readonly name: string; readonly label: string }[] = [
  { id: 'carousell', name: 'platformCarousell', label: '旋轉拍賣' },
  { id: 'shopee', name: 'platformShopee', label: '蝦皮購物' },
  { id: 'facebook_marketplace', name: 'platformFacebook', label: 'Facebook Marketplace' },
]

/** Popup 進入點。 */
export function startPopup(root: HTMLElement): void {
  root.replaceChildren(createSettingsForm())
  const form = root.querySelector('form')
  if (!(form instanceof HTMLFormElement)) return

  let dirty = false
  void loadFilterConfig().then((config) => {
    if (dirty) return
    fillForm(form, config)
  })

  form.addEventListener('submit', (event) => {
    event.preventDefault()
  })
  form.addEventListener('change', () => {
    dirty = true
    void persist(readForm(form), form)
  })
  form.querySelector('[data-action="reset"]')?.addEventListener('click', () => {
    dirty = true
    const defaults = normalizeFilterConfig(DEFAULT_FILTER_CONFIG)
    void persist(defaults, form)
  })
}

async function persist(config: FilterConfig, form: HTMLFormElement): Promise<void> {
  const saved = await saveFilterConfig(config)
  fillForm(form, saved)
  await syncActiveTab(saved)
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

const KOFI_HREF = 'https://ko-fi.com/M5I62BSS6T'
const SVG_NS = 'http://www.w3.org/2000/svg'

function createSettingsForm(): HTMLFormElement {
  const form = document.createElement('form')
  form.className = 'settings'
  form.innerHTML = `
    <header class="header">
      <div>
        <h1>C2C 價格過濾</h1>
        <p>變更會立即儲存，並套用到目前分頁。</p>
      </div>
    </header>
    <label class="row switch">
      <span>啟用過濾</span>
      <input name="enabled" type="checkbox" />
    </label>
    <fieldset>
      <legend>顯示方式</legend>
      <label><input name="displayMode" type="radio" value="dimmed" /> 半透明</label>
      <label><input name="displayMode" type="radio" value="hidden" /> 完全隱藏</label>
    </fieldset>
    <div class="grid">
      <label>最低價 <input name="minPrice" type="number" min="0" step="1" inputmode="numeric" /></label>
      <label>最高價 <input name="maxPrice" type="number" min="0" step="1" inputmode="numeric" /></label>
      <label>已售保留天數 <input name="soldMaxDays" type="number" min="0" step="1" inputmode="numeric" /></label>
      <label>同賣家上限 <input name="maxListingsPerSeller" type="number" min="1" step="1" inputmode="numeric" /></label>
    </div>
    <label class="row switch">
      <span>排除 IQR 價格離群值</span>
      <input name="enableIqrOutlier" type="checkbox" />
    </label>
    <label class="row switch">
      <span>過濾沒有日期的已售出商品</span>
      <input name="filterSoldWithoutDate" type="checkbox" />
    </label>
    <fieldset>
      <legend>套用平台</legend>
      ${PLATFORM_FIELDS.map(
        (platform) =>
          `<label class="row switch"><span>${platform.label}</span><input name="${platform.name}" type="checkbox" /></label>`,
      ).join('')}
    </fieldset>
    <button class="reset" data-action="reset" type="button">重設預設值</button>
  `
  const currentVersion = readCurrentVersion()
  form.querySelector('.header')?.append(createVersionBadge(currentVersion))
  form.append(createUpdateSection(currentVersion), createSupportCard())
  return form
}

function readCurrentVersion(): string {
  return chrome?.runtime?.getManifest?.()?.version || '0.1.0'
}

function formatVersionLabel(version: string): string {
  return /^[vV]/.test(version) ? version : `v${version}`
}

function createVersionBadge(version: string): HTMLSpanElement {
  const badge = document.createElement('span')
  badge.className = 'version-badge'
  badge.title = '目前版本'
  badge.textContent = formatVersionLabel(version)
  return badge
}

/** 檢查更新只在按鈕點擊後送出，不在 Popup 開啟時背景查詢。 */
function createUpdateSection(currentVersion: string): HTMLElement {
  const section = document.createElement('section')
  section.className = 'update-check'

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'update-button'
  button.dataset.action = 'check-update'
  button.textContent = '檢查更新'

  const result = document.createElement('p')
  result.className = 'update-result'
  result.hidden = true
  result.setAttribute('aria-live', 'polite')

  button.addEventListener('click', () => {
    void runUpdateCheck(button, result, currentVersion)
  })

  section.append(button, result)
  return section
}

async function runUpdateCheck(
  button: HTMLButtonElement,
  result: HTMLParagraphElement,
  currentVersion: string,
): Promise<void> {
  button.disabled = true
  button.textContent = '檢查中…'
  button.setAttribute('aria-busy', 'true')
  result.hidden = true
  result.replaceChildren()
  try {
    const outcome = await checkLatestRelease(currentVersion)
    renderUpdateResult(result, outcome)
    result.hidden = false
  } finally {
    button.disabled = false
    button.textContent = '檢查更新'
    button.removeAttribute('aria-busy')
  }
}

function renderUpdateResult(result: HTMLElement, outcome: UpdateCheckResult): void {
  result.replaceChildren()
  if (outcome.status === 'up_to_date') {
    result.textContent = `目前已是最新版本（${formatVersionLabel(outcome.currentVersion)}）`
    return
  }
  if (outcome.status === 'update_available') {
    result.append(
      document.createTextNode(`發現新版本 ${formatVersionLabel(outcome.latestVersion)}`),
      createExternalLink(outcome.releaseUrl, '前往下載'),
    )
    return
  }
  const message = outcome.message.trim() || '無法檢查更新，請稍後再試'
  result.append(document.createTextNode(message), createExternalLink(outcome.releaseUrl, '前往 Releases 頁面'))
}

function createExternalLink(href: string, label: string): HTMLAnchorElement {
  const link = document.createElement('a')
  link.className = 'update-link'
  link.href = href
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.textContent = label
  return link
}

/** 表單底部的 Ko-fi 贊助卡。文案與圖示皆由 DOM API 建立，不插入外部 HTML。 */
function createSupportCard(): HTMLElement {
  const card = document.createElement('aside')
  card.className = 'support'

  const copy = document.createElement('p')
  copy.textContent = '覺得好用？免費無廣告，歡迎請我喝杯咖啡支持持續維護 ☕'

  const link = document.createElement('a')
  link.className = 'support-link'
  link.href = KOFI_HREF
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.append(createCoffeeIcon(), document.createTextNode('請我喝杯咖啡（Ko-fi）'))

  card.append(copy, link)
  return card
}

function createCoffeeIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')

  const cup = document.createElementNS(SVG_NS, 'path')
  cup.setAttribute('fill', 'currentColor')
  cup.setAttribute(
    'd',
    'M20 3H4v10c0 2.21 1.79 4 4 4h6c2.21 0 4-1.79 4-4v-3h2c1.11 0 2-.89 2-2V5c0-1.11-.89-2-2-2zm0 5h-2V5h2v3zM4 19h16v2H4z',
  )
  svg.append(cup)
  return svg
}

function fillForm(form: HTMLFormElement, config: FilterConfig): void {
  setChecked(form, 'enabled', config.enabled)
  setRadio(form, 'displayMode', config.displayMode)
  setNumber(form, 'minPrice', config.minPrice)
  setNumber(form, 'maxPrice', config.maxPrice)
  setNumber(form, 'soldMaxDays', config.soldMaxDays)
  setNumber(form, 'maxListingsPerSeller', config.maxListingsPerSeller)
  setChecked(form, 'enableIqrOutlier', config.enableIqrOutlier)
  setChecked(form, 'filterSoldWithoutDate', config.filterSoldWithoutDate)
  for (const platform of PLATFORM_FIELDS) {
    setChecked(form, platform.name, config.platforms[platform.id])
  }
}

function readForm(form: HTMLFormElement): FilterConfig {
  const platforms = {
    carousell: isChecked(form, 'platformCarousell'),
    shopee: isChecked(form, 'platformShopee'),
    facebook_marketplace: isChecked(form, 'platformFacebook'),
  }
  return normalizeFilterConfig({
    enabled: isChecked(form, 'enabled'),
    displayMode: radioValue(form, 'displayMode'),
    minPrice: numberValue(form, 'minPrice'),
    maxPrice: numberValue(form, 'maxPrice'),
    enableIqrOutlier: isChecked(form, 'enableIqrOutlier'),
    soldMaxDays: numberValue(form, 'soldMaxDays'),
    filterSoldWithoutDate: isChecked(form, 'filterSoldWithoutDate'),
    maxListingsPerSeller: numberValue(form, 'maxListingsPerSeller'),
    platforms,
  })
}

function inputNamed(form: HTMLFormElement, name: string): HTMLInputElement | null {
  const field = form.elements.namedItem(name)
  return field instanceof HTMLInputElement ? field : null
}

function setChecked(form: HTMLFormElement, name: string, checked: boolean): void {
  const field = inputNamed(form, name)
  if (field) field.checked = checked
}

function setNumber(form: HTMLFormElement, name: string, value: number): void {
  const field = inputNamed(form, name)
  if (field) field.value = String(value)
}

function setRadio(form: HTMLFormElement, name: string, value: string): void {
  const field = form.elements.namedItem(name)
  if (!(field instanceof RadioNodeList)) return
  for (const node of field) {
    if (node instanceof HTMLInputElement) node.checked = node.value === value
  }
}

function isChecked(form: HTMLFormElement, name: string): boolean {
  return inputNamed(form, name)?.checked ?? false
}

function radioValue(form: HTMLFormElement, name: string): string | undefined {
  const field = form.elements.namedItem(name)
  if (field instanceof RadioNodeList) return field.value || undefined
  if (field instanceof HTMLInputElement) return field.value
  return undefined
}

function numberValue(form: HTMLFormElement, name: string): number | undefined {
  const raw = inputNamed(form, name)?.value.trim() ?? ''
  if (raw === '') return undefined
  const value = Number(raw)
  return Number.isFinite(value) ? value : undefined
}

const popupRoot = document.querySelector<HTMLElement>('#app')
if (popupRoot) startPopup(popupRoot)
