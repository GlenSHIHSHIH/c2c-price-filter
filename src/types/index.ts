import type { LocalePreference } from '../i18n'

/** 支援的 C2C 平台識別碼 */
export type PlatformId = 'carousell' | 'shopee' | 'facebook_marketplace' | 'coupang'

/** 被過濾商品的呈現方式 */
export type FilterDisplayMode = 'dimmed' | 'hidden'

/** 過濾原因代碼 */
export type FilterReasonCode =
  | 'price_too_low'
  | 'price_too_high'
  | 'price_placeholder'
  | 'price_outlier'
  | 'sold_stale'
  | 'seller_spam'

/** 單一套用在商品上的過濾原因 */
export interface FilterReason {
  /** 原因代碼 */
  readonly code: FilterReasonCode
  /** 顯示給使用者的簡短說明，已依設定語系在地化 */
  readonly label: string
  /** 補充細節，例如門檻值或計算依據 */
  readonly detail?: string
}

/** 從搜尋結果頁抽出的單一商品 */
export interface ListingItem {
  /** 平台內商品識別碼 */
  readonly id: string
  /** 來源平台 */
  readonly platform: PlatformId
  /** 搜尋結果中的商品卡片節點 */
  readonly element: HTMLElement
  /** 商品標題 */
  readonly title: string
  /** 解析後價格；無法解析時為 null */
  readonly price: number | null
  /** 頁面上的原始價格文字 */
  readonly rawPriceText: string
  /** 賣家識別碼；頁面未提供時為 null */
  readonly sellerId: string | null
  /** 賣家顯示名稱；頁面未提供時為 null */
  readonly sellerName: string | null
  /** 是否已售出 */
  readonly isSold: boolean
  /** 刊登距今天數；無法判斷時為 null */
  readonly listedDaysAgo: number | null
  /** 商品頁網址；無法取得時為 null */
  readonly url: string | null
}

/** 使用者可調整的過濾設定 */
export interface FilterConfig {
  /** 是否啟用過濾 */
  enabled: boolean
  /** 被過濾商品的呈現方式，預設為 dimmed */
  displayMode: FilterDisplayMode
  /** 最低合理價格（含），預設為 10 */
  minPrice: number
  /** 最高合理價格（含），預設為 99999 */
  maxPrice: number
  /** 是否以四分位距排除價格離群值，預設為 true */
  enableIqrOutlier: boolean
  /** 已售出商品保留天數上限，預設為 3 */
  soldMaxDays: number
  /** 已售出但沒有日期時是否過濾，預設為 true */
  filterSoldWithoutDate: boolean
  /** 同一賣家允許出現的商品數上限，預設為 3 */
  maxListingsPerSeller: number
  /** UI 字型大小（px，範圍 11–20，預設 13） */
  fontSize: number
  /** 各平台是否套用過濾 */
  platforms: Record<PlatformId, boolean>
  /** 介面語系偏好，預設為 auto（跟隨瀏覽器語言）；影響 Popup、橫幅與過濾原因文字 */
  locale: LocalePreference
}

/** 經過過濾評估後的商品 */
export interface FilteredListing {
  /** 原始商品 */
  readonly item: ListingItem
  /** 是否應被過濾 */
  readonly isFiltered: boolean
  /** 命中的過濾原因；未過濾時為空陣列 */
  readonly reasons: readonly FilterReason[]
  /** 此商品在同一賣家於本次結果中的出現次序，由 1 起算 */
  readonly sellerOccurrence: number
}

/** 各類過濾命中次數 */
export interface FilterBreakdown {
  /** 價格異常件數，包含過低、過高、占位價與離群值 */
  readonly priceAnomaly: number
  /** 已售出過久或已售出但缺少日期的件數 */
  readonly soldStale: number
  /** 同一賣家超量刊登的件數 */
  readonly sellerSpam: number
}

/** 本次搜尋結果的價格統計 */
export interface PriceStats {
  /** 掃描到的商品總數 */
  readonly totalCount: number
  /** 納入價格統計的有效價格件數 */
  readonly validCount: number
  /** 被過濾的商品件數 */
  readonly filteredCount: number
  /** 有效價格平均值；無有效價格時為 null */
  readonly averagePrice: number | null
  /** 有效價格中位數；無有效價格時為 null */
  readonly medianPrice: number | null
  /** 有效價格最小值；無有效價格時為 null */
  readonly minValidPrice: number | null
  /** 有效價格最大值；無有效價格時為 null */
  readonly maxValidPrice: number | null
  /** 有效價格第 25 百分位；無有效價格時為 null */
  readonly p25Price: number | null
  /** 有效價格第 75 百分位；無有效價格時為 null */
  readonly p75Price: number | null
  /** 過濾原因分類計數 */
  readonly breakdown: FilterBreakdown
}

/** 過濾引擎的完整評估結果 */
export interface EvaluationResult {
  /** 逐筆評估結果，順序與輸入一致 */
  readonly listings: readonly FilteredListing[]
  /** 對應的價格與過濾統計 */
  readonly stats: PriceStats
}

/** 單一平台的頁面解析與掛載契約 */
export interface PlatformAdapter {
  /** 平台識別碼 */
  readonly platformId: PlatformId
  /** 網址是否屬於此平台 */
  matches(url: URL): boolean
  /** 網址是否為搜尋結果頁 */
  isSearchPage(url: URL): boolean
  /** 從頁面根節點抽出商品清單 */
  extractListings(root: ParentNode): ListingItem[]
  /** 取得統計橫幅的掛載點；找不到時回傳 null */
  getBannerMountTarget(doc: Document): HTMLElement | null
}

/**
 * Popup 與 Content Script 之間的執行期訊息。
 * 以 type 區分同步設定、查詢狀態與狀態回報。
 */
export type RuntimeMessage =
  | {
      /** 訊息種類：Popup 要求 Content Script 套用設定 */
      readonly type: 'sync_config'
      /** 要套用的完整過濾設定 */
      readonly config: FilterConfig
    }
  | {
      /** 訊息種類：Popup 查詢目前頁面狀態 */
      readonly type: 'query_status'
    }
  | {
      /** 訊息種類：Content Script 回報目前頁面狀態 */
      readonly type: 'status_snapshot'
      /** 目前頁面平台；非目標頁面時為 null */
      readonly platformId: PlatformId | null
      /** 最新統計；尚未完成掃描時為 null */
      readonly stats: PriceStats | null
      /** Content Script 目前持有的過濾設定 */
      readonly config: FilterConfig
    }
