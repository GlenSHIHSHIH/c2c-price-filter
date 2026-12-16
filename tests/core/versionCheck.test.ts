import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  GITHUB_RELEASES_API_URL,
  GITHUB_RELEASES_PAGE_URL,
  checkLatestRelease,
  isNewerVersion,
  parseSemver,
} from '../../src/core/versionCheck'

const TRUSTED_RELEASE_URL = 'https://github.com/GlenSHIHSHIH/c2c-price-filter/releases/tag/v0.2.0'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('parseSemver', () => {
  it.each([
    ['1.2.3', [1, 2, 3]],
    ['v1.2.3', [1, 2, 3]],
    ['V0.0.0', [0, 0, 0]],
    ['  v2.0.1  ', [2, 0, 1]],
    ['01.02.03', [1, 2, 3]],
  ] as const)('解析 %s', (raw, expected) => {
    expect(parseSemver(raw)).toEqual(expected)
  })

  it.each(['', '1.2', '1.2.3.4', 'v1.2.3-beta', '1.2.a', 'vv1.2.3', 'V', '-1.2.3', '1.-2.3'])(
    '拒絕無效字串 %s',
    (raw) => {
      expect(parseSemver(raw)).toBeNull()
    },
  )
})

describe('isNewerVersion', () => {
  it('主版號升級視為較新', () => {
    expect(isNewerVersion('0.9.9', '1.0.0')).toBe(true)
    expect(isNewerVersion('v0.9.9', 'V1.0.0')).toBe(true)
  })

  it('次版號升級視為較新', () => {
    expect(isNewerVersion('1.0.9', '1.1.0')).toBe(true)
  })

  it('修訂版升級視為較新', () => {
    expect(isNewerVersion('1.2.3', '1.2.4')).toBe(true)
  })

  it('相同版號不是較新', () => {
    expect(isNewerVersion('1.2.3', '1.2.3')).toBe(false)
    expect(isNewerVersion('v1.2.3', '1.2.3')).toBe(false)
  })

  it('降版不是較新', () => {
    expect(isNewerVersion('1.2.3', '1.2.2')).toBe(false)
    expect(isNewerVersion('1.2.0', '1.1.9')).toBe(false)
    expect(isNewerVersion('2.0.0', '1.9.9')).toBe(false)
  })

  it('無效字串不是較新', () => {
    expect(isNewerVersion('nope', '1.0.0')).toBe(false)
    expect(isNewerVersion('1.0.0', '1.0')).toBe(false)
    expect(isNewerVersion('', '')).toBe(false)
    expect(isNewerVersion('v1.2.3-beta', '1.2.4')).toBe(false)
  })
})

describe('checkLatestRelease', () => {
  it('公開的 GitHub 位址固定', () => {
    expect(GITHUB_RELEASES_API_URL).toBe(
      'https://api.github.com/repos/GlenSHIHSHIH/c2c-price-filter/releases/latest',
    )
    expect(GITHUB_RELEASES_PAGE_URL).toBe('https://github.com/GlenSHIHSHIH/c2c-price-filter/releases/latest')
  })

  it('遠端版號相同時回報已是最新，並保留可信 html_url', async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.signal).toBeInstanceOf(AbortSignal)
      expect(init?.signal?.aborted).toBe(false)
      return jsonResponse({
        tag_name: 'v0.1.0',
        html_url: 'https://github.com/GlenSHIHSHIH/c2c-price-filter/releases/tag/v0.1.0',
      })
    })

    const result = await checkLatestRelease('0.1.0', fetchImpl as typeof fetch)

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(GITHUB_RELEASES_API_URL)
    expect(result).toEqual({
      status: 'up_to_date',
      currentVersion: '0.1.0',
      latestVersion: '0.1.0',
      releaseUrl: 'https://github.com/GlenSHIHSHIH/c2c-price-filter/releases/tag/v0.1.0',
    })
  })

  it('遠端版號較舊時仍視為目前已是最新', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        tag_name: 'v0.0.9',
        html_url: TRUSTED_RELEASE_URL,
      }),
    )

    await expect(checkLatestRelease('0.1.0', fetchImpl as typeof fetch)).resolves.toEqual({
      status: 'up_to_date',
      currentVersion: '0.1.0',
      latestVersion: '0.0.9',
      releaseUrl: TRUSTED_RELEASE_URL,
    })
  })

  it('遠端版號較新時回報可更新', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        tag_name: 'v0.2.0',
        html_url: TRUSTED_RELEASE_URL,
      }),
    )

    await expect(checkLatestRelease('0.1.0', fetchImpl as typeof fetch)).resolves.toEqual({
      status: 'update_available',
      currentVersion: '0.1.0',
      latestVersion: '0.2.0',
      releaseUrl: TRUSTED_RELEASE_URL,
    })
  })

  it('非 2xx HTTP 狀態回報錯誤', async () => {
    const fetchImpl = vi.fn(async () => new Response('missing', { status: 404 }))

    await expect(checkLatestRelease('0.1.0', fetchImpl as typeof fetch)).resolves.toEqual({
      status: 'error',
      errorCode: 'http_error',
      httpStatus: 404,
      releaseUrl: GITHUB_RELEASES_PAGE_URL,
    })
  })

  it('網路例外回報錯誤', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })

    await expect(checkLatestRelease('0.1.0', fetchImpl as typeof fetch)).resolves.toEqual({
      status: 'error',
      errorCode: 'network',
      releaseUrl: GITHUB_RELEASES_PAGE_URL,
    })
  })

  it('不可信 html_url 回退到 Releases 頁面', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        tag_name: 'v9.9.9',
        html_url: 'https://github.com/GlenSHIHSHIH/c2c-price-filter.evil/releases/latest',
      }),
    )

    await expect(checkLatestRelease('0.1.0', fetchImpl as typeof fetch)).resolves.toEqual({
      status: 'update_available',
      currentVersion: '0.1.0',
      latestVersion: '9.9.9',
      releaseUrl: GITHUB_RELEASES_PAGE_URL,
    })
  })

  it('缺少或不是 https GitHub 倉庫網址時回退', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        tag_name: 'v0.2.0',
        html_url: 'http://github.com/GlenSHIHSHIH/c2c-price-filter/releases/tag/v0.2.0',
      }),
    )

    const result = await checkLatestRelease('0.1.0', fetchImpl as typeof fetch)
    expect(result.status).toBe('update_available')
    if (result.status === 'update_available') {
      expect(result.releaseUrl).toBe(GITHUB_RELEASES_PAGE_URL)
    }
  })

  it('完成後會清除 timeout', async () => {
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout')
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        tag_name: 'v0.1.0',
        html_url: TRUSTED_RELEASE_URL,
      }),
    )

    await checkLatestRelease('0.1.0', fetchImpl as typeof fetch)
    expect(clearSpy).toHaveBeenCalled()
  })

  it('超過 8 秒未回應時回傳逾時', async () => {
    vi.useFakeTimers()
    const fetchImpl = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        const abort = () => {
          const error = new Error('The operation was aborted')
          error.name = 'AbortError'
          reject(error)
        }
        if (init?.signal?.aborted) {
          abort()
          return
        }
        init?.signal?.addEventListener('abort', abort, { once: true })
      })
    })

    const pending = checkLatestRelease('0.1.0', fetchImpl as typeof fetch)
    await vi.advanceTimersByTimeAsync(8000)

    await expect(pending).resolves.toEqual({
      status: 'error',
      errorCode: 'timeout',
      releaseUrl: GITHUB_RELEASES_PAGE_URL,
    })
  })
})

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}
