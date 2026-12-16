import type { PlatformAdapter } from '../types'
import { carousellAdapter } from './carousell'
import { coupangAdapter } from './coupang'
import { facebookMarketplaceAdapter } from './facebookMarketplace'
import { shopeeAdapter } from './shopee'

/** 已註冊的平台轉接器，順序即解析優先序。 */
export const platformAdapters: readonly PlatformAdapter[] = [
  carousellAdapter,
  shopeeAdapter,
  facebookMarketplaceAdapter,
  coupangAdapter,
]

/** 依網址解析對應的平台轉接器；非目標網站時回傳 null。 */
export function resolveAdapter(url: URL): PlatformAdapter | null {
  return platformAdapters.find((adapter) => adapter.matches(url)) ?? null
}
