export const GITHUB_RELEASES_API_URL =
  'https://api.github.com/repos/GlenSHIHSHIH/c2c-price-filter/releases/latest'

export const GITHUB_RELEASES_PAGE_URL =
  'https://github.com/GlenSHIHSHIH/c2c-price-filter/releases/latest'

const TRUSTED_RELEASE_URL_PREFIX = 'https://github.com/GlenSHIHSHIH/c2c-price-filter/'
const RELEASE_CHECK_TIMEOUT_MS = 8000
const SEMVER_PATTERN = /^[vV]?(\d+)\.(\d+)\.(\d+)$/

/** 檢查更新失敗原因 */
export type UpdateCheckErrorCode = 'http_error' | 'invalid_payload' | 'invalid_version' | 'timeout' | 'network'

export type UpdateCheckResult =
  | {
      status: 'up_to_date'
      currentVersion: string
      latestVersion: string
      releaseUrl: string
    }
  | {
      status: 'update_available'
      currentVersion: string
      latestVersion: string
      releaseUrl: string
    }
  | {
      status: 'error'
      /** 穩定錯誤代碼，由 Popup 依語系轉成顯示文字 */
      errorCode: UpdateCheckErrorCode
      /** errorCode 為 http_error 時的 HTTP 狀態碼 */
      httpStatus?: number
      releaseUrl: string
    }

/** 解析 major.minor.patch。允許開頭 v 或 V，其餘格式回傳 null。 */
export function parseSemver(raw: string): [number, number, number] | null {
  if (typeof raw !== 'string') return null
  const match = SEMVER_PATTERN.exec(raw.trim())
  if (match === null) return null

  const major = toSafeInteger(match[1])
  const minor = toSafeInteger(match[2])
  const patch = toSafeInteger(match[3])
  if (major === null || minor === null || patch === null) return null
  return [major, minor, patch]
}

/** latest 比 current 新時回傳 true。任一版號無法解析時回傳 false。 */
export function isNewerVersion(current: string, latest: string): boolean {
  const currentParts = parseSemver(current)
  const latestParts = parseSemver(latest)
  if (currentParts === null || latestParts === null) return false

  const [currentMajor, currentMinor, currentPatch] = currentParts
  const [latestMajor, latestMinor, latestPatch] = latestParts
  if (latestMajor !== currentMajor) return latestMajor > currentMajor
  if (latestMinor !== currentMinor) return latestMinor > currentMinor
  return latestPatch > currentPatch
}

/**
 * 讀取 GitHub Releases 的最新版 JSON，只比較版號，不執行回應內容。
 * 呼叫端應只在使用者主動檢查時呼叫。
 */
export async function checkLatestRelease(
  currentVersion: string,
  fetchImpl: typeof fetch = fetch,
): Promise<UpdateCheckResult> {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => {
    controller.abort()
  }, RELEASE_CHECK_TIMEOUT_MS)

  try {
    const response = await fetchImpl(GITHUB_RELEASES_API_URL, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller.signal,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })

    if (!response.ok) {
      return {
        status: 'error',
        errorCode: 'http_error',
        httpStatus: response.status,
        releaseUrl: GITHUB_RELEASES_PAGE_URL,
      }
    }

    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      return {
        status: 'error',
        errorCode: 'invalid_payload',
        releaseUrl: GITHUB_RELEASES_PAGE_URL,
      }
    }

    const release = readReleasePayload(payload)
    if (release === null || parseSemver(currentVersion) === null) {
      return {
        status: 'error',
        errorCode: 'invalid_version',
        releaseUrl: resolveReleaseUrl(release?.htmlUrl),
      }
    }

    const latestParsed = parseSemver(release.tagName)
    if (latestParsed === null) {
      return {
        status: 'error',
        errorCode: 'invalid_version',
        releaseUrl: resolveReleaseUrl(release.htmlUrl),
      }
    }

    const latestVersion = `${latestParsed[0]}.${latestParsed[1]}.${latestParsed[2]}`
    const releaseUrl = resolveReleaseUrl(release.htmlUrl)
    if (isNewerVersion(currentVersion, latestVersion)) {
      return {
        status: 'update_available',
        currentVersion,
        latestVersion,
        releaseUrl,
      }
    }

    return {
      status: 'up_to_date',
      currentVersion,
      latestVersion,
      releaseUrl,
    }
  } catch (error) {
    return {
      status: 'error',
      errorCode: isAbortError(error) ? 'timeout' : 'network',
      releaseUrl: GITHUB_RELEASES_PAGE_URL,
    }
  } finally {
    clearTimeout(timeoutId)
  }
}

function toSafeInteger(raw: string | undefined): number | null {
  if (raw === undefined) return null
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < 0) return null
  return value
}

function readReleasePayload(payload: unknown): { tagName: string; htmlUrl: unknown } | null {
  if (typeof payload !== 'object' || payload === null) return null
  const tagName = 'tag_name' in payload ? payload.tag_name : undefined
  if (typeof tagName !== 'string' || tagName.trim() === '') return null
  const htmlUrl = 'html_url' in payload ? payload.html_url : undefined
  return { tagName, htmlUrl }
}

function resolveReleaseUrl(htmlUrl: unknown): string {
  if (typeof htmlUrl === 'string' && htmlUrl.startsWith(TRUSTED_RELEASE_URL_PREFIX)) {
    return htmlUrl
  }
  return GITHUB_RELEASES_PAGE_URL
}

function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
}
