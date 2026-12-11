import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPageObserver } from '../../src/content/observer'

describe('createPageObserver', () => {
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('以 250 毫秒去抖動頁面變更，並忽略擴充功能自己的節點', async () => {
    vi.useFakeTimers()
    const onMutate = vi.fn()
    const observer = createPageObserver(onMutate)
    observer.start()

    const badge = document.createElement('span')
    badge.setAttribute('data-c2c-pf-ui', 'badge')
    document.body.append(badge)
    await vi.advanceTimersByTimeAsync(250)
    expect(onMutate).not.toHaveBeenCalled()

    document.body.append(document.createElement('article'))
    await vi.advanceTimersByTimeAsync(249)
    expect(onMutate).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(onMutate).toHaveBeenCalledOnce()

    observer.stop()
  })

  it('攔截瀏覽歷程變更，stop 後還原且不再觸發', async () => {
    vi.useFakeTimers()
    const onMutate = vi.fn()
    const observer = createPageObserver(onMutate, 250)
    observer.start()

    history.pushState({}, '', '/search')
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await vi.advanceTimersByTimeAsync(250)
    expect(onMutate).toHaveBeenCalledOnce()

    observer.stop()
    onMutate.mockClear()
    history.pushState({}, '', '/after-stop')
    history.replaceState({}, '', '/replaced')
    window.dispatchEvent(new PopStateEvent('popstate'))
    await vi.advanceTimersByTimeAsync(250)
    expect(onMutate).not.toHaveBeenCalled()
  })
})
