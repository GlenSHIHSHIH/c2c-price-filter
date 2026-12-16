import { resolveAdapter } from '../adapters/registry'
import { evaluateListings } from '../core/filterEngine'
import { platformDisplayName, resolveLocale } from '../i18n'
import { loadFilterConfig, normalizeFilterConfig, saveFilterConfig, subscribeFilterConfig } from '../storage/config'
import type { FilterConfig, PlatformId, PriceStats, RuntimeMessage } from '../types'
import { createPageObserver } from './observer'
import { applyCardEffects, clearAllEffects, renderBanner } from './renderer'
import { closeSettingsModal, openSettingsModal } from './settingsModal'

interface PageState {
  config: FilterConfig
  platformId: PlatformId | null
  stats: PriceStats | null
  showAll: boolean
  started: boolean
}

const state: PageState = {
  config: normalizeFilterConfig(undefined),
  platformId: null,
  stats: null,
  showAll: false,
  started: false,
}

/** Content Script 進入點。 */
export function startContentScript(): void {
  if (state.started) return
  state.started = true

  const observer = createPageObserver(() => {
    refresh()
  })
  observer.start()
  subscribeFilterConfig((config) => {
    state.config = config
    refresh()
  })
  bindRuntimeMessages()

  void loadFilterConfig().then((config) => {
    state.config = config
    refresh()
  })
}

function bindRuntimeMessages(): void {
  if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return
  chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    const parsed = parseRuntimeMessage(message)
    if (parsed === null) return undefined
    if (parsed.type === 'sync_config') {
      state.config = parsed.config
      refresh()
    }
    if (parsed.type === 'sync_config' || parsed.type === 'query_status') {
      sendResponse(snapshot())
    }
    return undefined
  })
}

function refresh(): void {
  try {
    renderCurrentPage()
  } catch (error) {
    console.error('C2C Price Filter: failed to scan the page', error)
  }
}

function renderCurrentPage(): void {
  const url = new URL(window.location.href)
  const adapter = resolveAdapter(url)
  const onSearchPage = adapter?.isSearchPage(url) ?? false
  const platformEnabled = adapter ? state.config.platforms[adapter.platformId] : false
  state.platformId = onSearchPage && adapter ? adapter.platformId : null

  if (!adapter || !onSearchPage) {
    closeSettingsModal()
    clearAllEffects(document)
    state.stats = null
    return
  }

  if (!state.config.enabled || !platformEnabled) {
    clearAllEffects(document)
    state.stats = null
    return
  }

  const evaluation = evaluateListings(adapter.extractListings(document), state.config)
  state.stats = evaluation.stats
  clearAllEffects(document)

  const locale = resolveLocale(state.config.locale)
  const mountTarget = adapter.getBannerMountTarget(document)
  if (mountTarget) {
    renderBanner({
      mountTarget,
      stats: evaluation.stats,
      config: state.config,
      platformName: platformDisplayName(locale, adapter.platformId),
      showAll: state.showAll,
      onToggleDisplayMode: () => {
        const displayMode = state.config.displayMode === 'dimmed' ? 'hidden' : 'dimmed'
        void saveFilterConfig({ displayMode }).then((config) => {
          state.config = config
          refresh()
        })
      },
      onToggleShowAll: () => {
        state.showAll = !state.showAll
        refresh()
      },
      onOpenSettings: () => {
        openSettingsModal({
          onConfigSaved: (config) => {
            state.config = config
            refresh()
          },
        })
      },
    })
  }

  if (!state.showAll) {
    applyCardEffects({
      listings: evaluation.listings,
      displayMode: state.config.displayMode,
      locale,
      fontSize: state.config.fontSize,
    })
  }
}

function snapshot(): RuntimeMessage {
  return {
    type: 'status_snapshot',
    platformId: state.platformId,
    stats: state.stats,
    config: state.config,
  }
}

function parseRuntimeMessage(message: unknown): RuntimeMessage | null {
  if (typeof message !== 'object' || message === null || !('type' in message)) return null
  if (message.type === 'query_status') return { type: 'query_status' }
  if (message.type === 'sync_config' && 'config' in message) {
    return { type: 'sync_config', config: normalizeFilterConfig(message.config) }
  }
  return null
}

startContentScript()
