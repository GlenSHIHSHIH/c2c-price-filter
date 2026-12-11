import { EXTENSION_UI_SELECTOR } from './constants'

/** 頁面 DOM 變更觀察器。 */
export interface PageObserver {
  /** 開始監聽 DOM 變更 */
  start: () => void
  /** 停止監聽並釋放資源 */
  stop: () => void
}

const DEFAULT_DEBOUNCE_MS = 250

/**
 * 建立頁面變更觀察器。
 * debounceMs 未提供時，以 250 毫秒去抖動。
 */
export function createPageObserver(onMutate: () => void, debounceMs?: number): PageObserver {
  const delay = debounceMs ?? DEFAULT_DEBOUNCE_MS
  let timer: ReturnType<typeof setTimeout> | null = null
  let observer: MutationObserver | null = null
  let running = false
  let restoreHistory: (() => void) | null = null

  const schedule = (): void => {
    if (!running) return
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      onMutate()
    }, delay)
  }

  const onHistorySignal = (): void => {
    schedule()
  }

  return {
    start() {
      if (running) return
      running = true
      observer = new MutationObserver((mutations) => {
        if (mutations.length === 0 || mutations.every(isOwnUiMutation)) return
        schedule()
      })
      observer.observe(document.documentElement, { childList: true, subtree: true })
      window.addEventListener('popstate', onHistorySignal)
      window.addEventListener('hashchange', onHistorySignal)
      restoreHistory = patchHistory(schedule)
    },
    stop() {
      if (!running) return
      running = false
      observer?.disconnect()
      observer = null
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      window.removeEventListener('popstate', onHistorySignal)
      window.removeEventListener('hashchange', onHistorySignal)
      restoreHistory?.()
      restoreHistory = null
    },
  }
}

function patchHistory(schedule: () => void): () => void {
  const originalPushState = history.pushState
  const originalReplaceState = history.replaceState
  const patchedPushState: History['pushState'] = function (this: History, ...args) {
    const result = originalPushState.apply(this, args)
    schedule()
    return result
  }
  const patchedReplaceState: History['replaceState'] = function (this: History, ...args) {
    const result = originalReplaceState.apply(this, args)
    schedule()
    return result
  }
  history.pushState = patchedPushState
  history.replaceState = patchedReplaceState
  return () => {
    if (history.pushState === patchedPushState) history.pushState = originalPushState
    if (history.replaceState === patchedReplaceState) history.replaceState = originalReplaceState
  }
}

function isOwnUiMutation(mutation: MutationRecord): boolean {
  const nodes = [...mutation.addedNodes, ...mutation.removedNodes]
  if (nodes.length > 0) return nodes.every(isExtensionUiNode)
  return mutation.target instanceof Element && mutation.target.closest(EXTENSION_UI_SELECTOR) !== null
}

function isExtensionUiNode(node: Node): boolean {
  if (node instanceof Element) return node.closest(EXTENSION_UI_SELECTOR) !== null
  return node.parentElement?.closest(EXTENSION_UI_SELECTOR) != null
}
