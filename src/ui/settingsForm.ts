import {
  LOCALE_NATIVE_NAMES,
  SUPPORTED_LOCALES,
  resolveLocale,
  t,
  type LocaleId,
  type LocalePreference,
  type MessageKey,
} from '../i18n'
import {
  DEFAULT_FILTER_CONFIG,
  loadFilterConfig,
  normalizeFilterConfig,
  saveFilterConfig,
} from '../storage/config'
import type { FilterConfig, PlatformId } from '../types'
import { checkLatestRelease, type UpdateCheckErrorCode, type UpdateCheckResult } from '../core/versionCheck'

export interface PlatformField {
  readonly id: PlatformId
  readonly name: string
  readonly labelKey: MessageKey
}

export const PLATFORM_FIELDS: readonly PlatformField[] = [
  { id: 'carousell', name: 'platformCarousell', labelKey: 'platformCarousell' },
  { id: 'shopee', name: 'platformShopee', labelKey: 'platformShopee' },
  { id: 'facebook_marketplace', name: 'platformFacebook', labelKey: 'platformFacebook' },
  { id: 'coupang', name: 'platformCoupang', labelKey: 'platformCoupang' },
]

export interface NumericFieldSpec {
  readonly name: 'minPrice' | 'maxPrice' | 'soldMaxDays' | 'maxListingsPerSeller'
  readonly labelKey: MessageKey
  readonly hintKey: MessageKey
  readonly min: number
}

export const NUMERIC_FIELDS: readonly NumericFieldSpec[] = [
  { name: 'minPrice', labelKey: 'minPrice', hintKey: 'minPriceHint', min: 0 },
  { name: 'maxPrice', labelKey: 'maxPrice', hintKey: 'maxPriceHint', min: 0 },
  { name: 'soldMaxDays', labelKey: 'soldMaxDays', hintKey: 'soldMaxDaysHint', min: 0 },
  { name: 'maxListingsPerSeller', labelKey: 'maxListingsPerSeller', hintKey: 'maxListingsPerSellerHint', min: 1 },
]

export interface MountSettingsFormOptions {
  /** 設定持久化完成後的回呼，Popup 用於同步分頁，Modal 用於重新套用過濾 */
  readonly onSaved?: (config: FilterConfig) => void | Promise<void>
  /** 解析後語系確定或切換時的回呼，由宿主更新 lang、dir 與標題 */
  readonly onLocaleChange?: (locale: LocaleId) => void
  /** 字型大小變更或載入時的回呼 */
  readonly onFontSizeChange?: (fontSize: number) => void
}

export interface UpdateSectionOptions {
  readonly locale: LocaleId
  readonly isCheckingUpdate: boolean
  readonly lastUpdateOutcome: UpdateCheckResult | null
  readonly onCheckUpdate: () => void
}

export interface UpdateSectionElements {
  readonly section: HTMLElement
  readonly button: HTMLButtonElement
  readonly result: HTMLParagraphElement
}

interface FormRenderOptions extends UpdateSectionOptions {
  readonly currentVersion: string
}

interface BuiltForm {
  readonly form: HTMLFormElement
  readonly resetButton: HTMLButtonElement
  readonly updateButton: HTMLButtonElement
  readonly updateResult: HTMLParagraphElement
}

const UPDATE_ERROR_MESSAGE_KEYS: Readonly<Record<Exclude<UpdateCheckErrorCode, 'http_error'>, MessageKey>> = {
  invalid_payload: 'updateErrorInvalidPayload',
  invalid_version: 'updateErrorInvalidVersion',
  timeout: 'updateErrorTimeout',
  network: 'updateErrorNetwork',
}

const KOFI_HREF = 'https://ko-fi.com/M5I62BSS6T'
const SVG_NS = 'http://www.w3.org/2000/svg'

/** 將共用設定表單掛載至指定容器，並回傳銷毀函式以停用未完成的非同步更新。 */
export function mountSettingsForm(root: HTMLElement, options: MountSettingsFormOptions = {}): () => void {
  const currentVersion = readCurrentVersion()
  let currentConfig: FilterConfig = normalizeFilterConfig(DEFAULT_FILTER_CONFIG)
  let currentLocale: LocaleId = resolveLocale(currentConfig.locale)
  let dirty = false
  let disposed = false
  let persistSeq = 0
  let isCheckingUpdate = false
  let lastUpdateOutcome: UpdateCheckResult | null = null
  let activeForm: HTMLFormElement | null = null
  let updateButton: HTMLButtonElement | null = null
  let updateResult: HTMLParagraphElement | null = null

  const applyLocale = (locale: LocaleId): void => {
    options.onLocaleChange?.(locale)
  }

  const applyFontSize = (fontSize: number): void => {
    options.onFontSizeChange?.(fontSize)
  }

  const render = (): HTMLFormElement => {
    applyLocale(currentLocale)
    applyFontSize(currentConfig.fontSize)
    const built = createSettingsForm({
      locale: currentLocale,
      currentVersion,
      isCheckingUpdate,
      lastUpdateOutcome,
      onCheckUpdate: () => {
        void handleUpdateCheck()
      },
    })
    activeForm = built.form
    updateButton = built.updateButton
    updateResult = built.updateResult

    built.form.addEventListener('submit', (event) => {
      event.preventDefault()
    })
    built.form.addEventListener('input', (event) => {
      const target = event.target
      if (target instanceof HTMLInputElement && target.name === 'fontSize') {
        const val = Number(target.value)
        if (Number.isFinite(val)) {
          applyFontSize(val)
          const valueSpan = built.form.querySelector('.range-value')
          if (valueSpan) valueSpan.textContent = `${val}px`
        }
      }
    })
    built.form.addEventListener('change', () => {
      dirty = true
      const newConfig = readForm(built.form)
      applyFontSize(newConfig.fontSize)
      const valueSpan = built.form.querySelector('.range-value')
      if (valueSpan) valueSpan.textContent = `${newConfig.fontSize}px`
      void persist(newConfig)
    })
    built.resetButton.addEventListener('click', () => {
      dirty = true
      const defaults = normalizeFilterConfig(DEFAULT_FILTER_CONFIG)
      applyFontSize(defaults.fontSize)
      void persist(defaults)
    })

    root.replaceChildren(built.form)
    fillForm(built.form, currentConfig)
    return built.form
  }

  const persist = async (config: FilterConfig): Promise<void> => {
    const seq = ++persistSeq
    const saved = await saveFilterConfig(config)
    if (disposed || seq !== persistSeq) return

    currentConfig = saved
    const nextLocale = resolveLocale(saved.locale)
    applyFontSize(saved.fontSize)
    if (nextLocale !== currentLocale) {
      currentLocale = nextLocale
      render()
    } else if (activeForm) {
      applyLocale(currentLocale)
      fillForm(activeForm, saved)
    }
    await options.onSaved?.(saved)
  }

  const handleUpdateCheck = async (): Promise<void> => {
    if (isCheckingUpdate || disposed) return
    isCheckingUpdate = true
    lastUpdateOutcome = null
    syncUpdateUi()

    try {
      const outcome = await checkLatestRelease(currentVersion)
      if (disposed) return
      lastUpdateOutcome = outcome
    } finally {
      if (!disposed) {
        isCheckingUpdate = false
        syncUpdateUi()
      }
    }
  }

  const syncUpdateUi = (): void => {
    if (updateButton) {
      updateButton.disabled = isCheckingUpdate
      updateButton.textContent = t(currentLocale, isCheckingUpdate ? 'checkingUpdate' : 'checkUpdate')
      if (isCheckingUpdate) {
        updateButton.setAttribute('aria-busy', 'true')
      } else {
        updateButton.removeAttribute('aria-busy')
      }
    }
    if (updateResult) {
      if (isCheckingUpdate || lastUpdateOutcome === null) {
        updateResult.hidden = true
        updateResult.replaceChildren()
      } else {
        renderUpdateResult(updateResult, lastUpdateOutcome, currentLocale)
        updateResult.hidden = false
      }
    }
  }

  render()

  void loadFilterConfig().then((config) => {
    if (disposed || dirty) return
    currentConfig = config
    const nextLocale = resolveLocale(config.locale)
    applyFontSize(config.fontSize)
    if (nextLocale !== currentLocale) {
      currentLocale = nextLocale
      render()
    } else if (activeForm) {
      applyLocale(currentLocale)
      fillForm(activeForm, config)
    }
  })

  return () => {
    disposed = true
  }
}

function createSettingsForm(options: FormRenderOptions): BuiltForm {
  const { locale, currentVersion } = options
  const form = document.createElement('form')
  form.className = 'settings'

  const header = createHeader(locale, currentVersion)
  const languageField = createLanguageField(locale)
  const fontSizeField = createFontSizeField(locale)
  const enableField = createSwitchField('enabled', t(locale, 'enableFilter'), t(locale, 'enableFilterHint'))
  const displayModeFieldset = createDisplayModeFieldset(locale)
  const numericGrid = createNumericGrid(locale)
  const iqrField = createSwitchField('enableIqrOutlier', t(locale, 'iqrOutlier'), t(locale, 'iqrOutlierHint'))
  const soldWithoutDateField = createSwitchField(
    'filterSoldWithoutDate',
    t(locale, 'filterSoldWithoutDate'),
    t(locale, 'filterSoldWithoutDateHint'),
  )
  const platformsFieldset = createPlatformsFieldset(locale)

  const resetButton = document.createElement('button')
  resetButton.className = 'reset'
  resetButton.dataset.action = 'reset'
  resetButton.type = 'button'
  resetButton.textContent = t(locale, 'resetDefaults')

  const updateSection = createUpdateSection(options)
  const supportCard = createSupportCard(locale)

  form.append(
    header,
    languageField,
    fontSizeField,
    enableField,
    displayModeFieldset,
    numericGrid,
    iqrField,
    soldWithoutDateField,
    platformsFieldset,
    resetButton,
    updateSection.section,
    supportCard,
  )

  return {
    form,
    resetButton,
    updateButton: updateSection.button,
    updateResult: updateSection.result,
  }
}

function createHeader(locale: LocaleId, currentVersion: string): HTMLElement {
  const header = document.createElement('header')
  header.className = 'header'

  const titleWrap = document.createElement('div')
  const title = document.createElement('h1')
  title.textContent = t(locale, 'appTitle')
  const subtitle = document.createElement('p')
  subtitle.textContent = t(locale, 'popupSubtitle')
  titleWrap.append(title, subtitle)

  header.append(titleWrap, createVersionBadge(locale, currentVersion))
  return header
}

function createFontSizeField(locale: LocaleId): HTMLDivElement {
  const field = document.createElement('div')
  field.className = 'field'

  const label = document.createElement('label')
  label.className = 'row range-row'

  const span = document.createElement('span')
  span.textContent = t(locale, 'fontSizeLabel')

  const controlWrap = document.createElement('div')
  controlWrap.className = 'range-control'

  const input = document.createElement('input')
  input.name = 'fontSize'
  input.type = 'range'
  input.min = '11'
  input.max = '20'
  input.step = '1'

  const valueSpan = document.createElement('span')
  valueSpan.className = 'range-value'
  valueSpan.textContent = '13px'

  controlWrap.append(input, valueSpan)
  label.append(span, controlWrap)
  field.append(label, createHint(t(locale, 'fontSizeHint')))
  return field
}

function createLanguageField(locale: LocaleId): HTMLDivElement {
  const field = document.createElement('div')
  field.className = 'field'

  const label = document.createElement('label')
  label.className = 'row select-row'

  const span = document.createElement('span')
  span.textContent = t(locale, 'languageLabel')

  const select = document.createElement('select')
  select.name = 'locale'

  const autoOption = document.createElement('option')
  autoOption.value = 'auto'
  autoOption.textContent = t(locale, 'languageAuto')
  select.append(autoOption)

  for (const id of SUPPORTED_LOCALES) {
    const option = document.createElement('option')
    option.value = id
    option.textContent = LOCALE_NATIVE_NAMES[id]
    select.append(option)
  }

  label.append(span, select)
  field.append(label, createHint(t(locale, 'languageHint')))
  return field
}

function createSwitchField(name: string, labelText: string, hintText?: string): HTMLDivElement {
  const field = document.createElement('div')
  field.className = 'field'

  const label = createSwitchLabel(name, labelText)
  field.append(label)
  if (hintText) {
    field.append(createHint(hintText))
  }
  return field
}

function createSwitchLabel(name: string, labelText: string): HTMLLabelElement {
  const label = document.createElement('label')
  label.className = 'row switch'

  const span = document.createElement('span')
  span.textContent = labelText

  const input = document.createElement('input')
  input.name = name
  input.type = 'checkbox'

  label.append(span, input)
  return label
}

function createDisplayModeFieldset(locale: LocaleId): HTMLFieldSetElement {
  const fieldset = document.createElement('fieldset')

  const legend = document.createElement('legend')
  legend.textContent = t(locale, 'displayMode')

  fieldset.append(
    legend,
    createRadioOption('displayMode', 'dimmed', t(locale, 'displayModeDimmed')),
    createRadioOption('displayMode', 'hidden', t(locale, 'displayModeHidden')),
    createHint(t(locale, 'displayModeHint')),
  )
  return fieldset
}

function createRadioOption(name: string, value: string, labelText: string): HTMLLabelElement {
  const label = document.createElement('label')
  const input = document.createElement('input')
  input.name = name
  input.type = 'radio'
  input.value = value
  label.append(input, document.createTextNode(labelText))
  return label
}

function createNumericGrid(locale: LocaleId): HTMLDivElement {
  const grid = document.createElement('div')
  grid.className = 'grid'

  for (const spec of NUMERIC_FIELDS) {
    const label = document.createElement('label')
    const title = document.createElement('span')
    title.textContent = t(locale, spec.labelKey)

    const input = document.createElement('input')
    input.name = spec.name
    input.type = 'number'
    input.min = String(spec.min)
    input.step = '1'
    input.inputMode = 'numeric'

    label.append(title, input, createHint(t(locale, spec.hintKey)))
    grid.append(label)
  }

  return grid
}

function createPlatformsFieldset(locale: LocaleId): HTMLFieldSetElement {
  const fieldset = document.createElement('fieldset')

  const legend = document.createElement('legend')
  legend.textContent = t(locale, 'platformsLegend')
  fieldset.append(legend)

  for (const platform of PLATFORM_FIELDS) {
    fieldset.append(createSwitchLabel(platform.name, t(locale, platform.labelKey)))
  }

  fieldset.append(createHint(t(locale, 'platformsHint')))
  return fieldset
}

function createHint(text: string): HTMLElement {
  const hint = document.createElement('small')
  hint.className = 'hint'
  hint.textContent = text
  return hint
}

function readCurrentVersion(): string {
  try {
    const version = typeof chrome !== 'undefined' ? chrome.runtime?.getManifest?.()?.version : undefined
    return version || '0.2.0'
  } catch {
    return '0.2.0'
  }
}

function formatVersionLabel(version: string): string {
  return /^[vV]/.test(version) ? version : `v${version}`
}

function createVersionBadge(locale: LocaleId, version: string): HTMLSpanElement {
  const badge = document.createElement('span')
  badge.className = 'version-badge'
  badge.title = t(locale, 'versionBadgeTitle')
  badge.textContent = formatVersionLabel(version)
  return badge
}

/** 檢查更新只在按鈕點擊後送出，不在介面開啟時背景查詢。 */
export function createUpdateSection(options: UpdateSectionOptions): UpdateSectionElements {
  const { locale, isCheckingUpdate, lastUpdateOutcome, onCheckUpdate } = options
  const section = document.createElement('section')
  section.className = 'update-check'

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'update-button'
  button.dataset.action = 'check-update'
  button.disabled = isCheckingUpdate
  button.textContent = t(locale, isCheckingUpdate ? 'checkingUpdate' : 'checkUpdate')
  if (isCheckingUpdate) {
    button.setAttribute('aria-busy', 'true')
  }

  const result = document.createElement('p')
  result.className = 'update-result'
  result.setAttribute('aria-live', 'polite')
  if (!isCheckingUpdate && lastUpdateOutcome !== null) {
    renderUpdateResult(result, lastUpdateOutcome, locale)
    result.hidden = false
  } else {
    result.hidden = true
  }

  button.addEventListener('click', onCheckUpdate)

  section.append(button, result)
  return { section, button, result }
}

function renderUpdateResult(result: HTMLElement, outcome: UpdateCheckResult, locale: LocaleId): void {
  result.replaceChildren()
  if (outcome.status === 'up_to_date') {
    result.textContent = t(locale, 'updateUpToDate', { version: formatVersionLabel(outcome.currentVersion) })
    return
  }
  if (outcome.status === 'update_available') {
    result.append(
      document.createTextNode(t(locale, 'updateAvailable', { version: formatVersionLabel(outcome.latestVersion) })),
      createExternalLink(outcome.releaseUrl, t(locale, 'updateDownload')),
    )
    return
  }
  result.append(
    document.createTextNode(formatUpdateError(locale, outcome)),
    createExternalLink(outcome.releaseUrl, t(locale, 'updateReleasesLink')),
  )
}

function formatUpdateError(
  locale: LocaleId,
  outcome: Extract<UpdateCheckResult, { status: 'error' }>,
): string {
  if (outcome.errorCode === 'http_error') {
    return t(locale, 'updateErrorHttp', { status: outcome.httpStatus ?? '?' })
  }
  return t(locale, UPDATE_ERROR_MESSAGE_KEYS[outcome.errorCode])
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
export function createSupportCard(locale: LocaleId): HTMLElement {
  const card = document.createElement('aside')
  card.className = 'support'

  const copy = document.createElement('p')
  copy.textContent = t(locale, 'supportCopy')

  const link = document.createElement('a')
  link.className = 'support-link'
  link.href = KOFI_HREF
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.append(createCoffeeIcon(), document.createTextNode(t(locale, 'supportButton')))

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

/** 將過濾設定填入表單欄位。 */
export function fillForm(form: HTMLFormElement, config: FilterConfig): void {
  setSelect(form, 'locale', config.locale)
  setNumber(form, 'fontSize', config.fontSize)
  const rangeValueSpan = form.querySelector('.range-value')
  if (rangeValueSpan) rangeValueSpan.textContent = `${config.fontSize}px`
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

/** 從表單讀取並正規化過濾設定。 */
export function readForm(form: HTMLFormElement): FilterConfig {
  const platforms = {
    carousell: isChecked(form, 'platformCarousell'),
    shopee: isChecked(form, 'platformShopee'),
    facebook_marketplace: isChecked(form, 'platformFacebook'),
    coupang: isChecked(form, 'platformCoupang'),
  }
  return normalizeFilterConfig({
    locale: selectValue(form, 'locale') as LocalePreference | undefined,
    fontSize: numberValue(form, 'fontSize'),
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

function setSelect(form: HTMLFormElement, name: string, value: string): void {
  const field = form.elements.namedItem(name)
  if (field instanceof HTMLSelectElement) field.value = value
}

function selectValue(form: HTMLFormElement, name: string): string | undefined {
  const field = form.elements.namedItem(name)
  return field instanceof HTMLSelectElement ? field.value : undefined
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
