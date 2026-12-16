import { describe, expect, it } from 'vitest'
import { carousellAdapter } from '../../src/adapters/carousell'
import { coupangAdapter } from '../../src/adapters/coupang'
import { facebookMarketplaceAdapter } from '../../src/adapters/facebookMarketplace'
import { resolveAdapter } from '../../src/adapters/registry'
import { shopeeAdapter } from '../../src/adapters/shopee'

describe('平台網址辨識', () => {
  it('依網址回傳對應 adapter，並區分搜尋頁與單品頁', () => {
    expect(resolveAdapter(new URL('https://tw.carousell.com/search/iphone'))).toBe(carousellAdapter)
    expect(resolveAdapter(new URL('https://www.carousell.com/categories/iphone'))).toBe(carousellAdapter)
    expect(carousellAdapter.isSearchPage(new URL('https://tw.carousell.com/p/iphone-13'))).toBe(false)

    expect(resolveAdapter(new URL('https://shopee.tw/search?keyword=iphone'))).toBe(shopeeAdapter)
    expect(shopeeAdapter.isSearchPage(new URL('https://shopee.tw/耳機-i.223344.556677'))).toBe(false)
    expect(shopeeAdapter.isSearchPage(new URL('https://shopee.tw/product/9988/7766'))).toBe(false)

    expect(resolveAdapter(new URL('https://www.facebook.com/marketplace/taipei/search'))).toBe(
      facebookMarketplaceAdapter,
    )
    expect(resolveAdapter(new URL('https://m.facebook.com/marketplace'))).toBe(facebookMarketplaceAdapter)
    expect(
      facebookMarketplaceAdapter.isSearchPage(new URL('https://www.facebook.com/marketplace/item/111222333')),
    ).toBe(false)

    expect(resolveAdapter(new URL('https://www.tw.coupang.com/search?q=iphone'))).toBe(coupangAdapter)
    expect(coupangAdapter.isSearchPage(new URL('https://www.tw.coupang.com/search?q=iphone'))).toBe(true)
    expect(resolveAdapter(new URL('https://www.tw.coupang.com/np/search?q=iphone'))).toBe(coupangAdapter)
    expect(coupangAdapter.isSearchPage(new URL('https://www.tw.coupang.com/np/search?q=iphone'))).toBe(true)
    expect(resolveAdapter(new URL('https://tw.coupang.com/np/categories/123'))).toBe(coupangAdapter)
    expect(coupangAdapter.isSearchPage(new URL('https://tw.coupang.com/np/categories/123'))).toBe(true)
    expect(resolveAdapter(new URL('https://www.tw.coupang.com/products/HARIO-V60-638175705677879'))).toBe(
      coupangAdapter,
    )
    expect(coupangAdapter.isSearchPage(new URL('https://www.tw.coupang.com/products/HARIO-V60-638175705677879'))).toBe(
      false,
    )
    expect(resolveAdapter(new URL('https://www.tw.coupang.com/vp/products/123456'))).toBe(coupangAdapter)
    expect(coupangAdapter.isSearchPage(new URL('https://www.tw.coupang.com/vp/products/123456'))).toBe(false)
    expect(coupangAdapter.matches(new URL('https://notcoupang.com'))).toBe(false)

    expect(resolveAdapter(new URL('https://example.com/search'))).toBeNull()
    expect(carousellAdapter.matches(new URL('https://notcarousell.com/search'))).toBe(false)
  })
})

describe('旋轉拍賣解析', () => {
  it('抽出標題、價格、賣家、相對時間與已售出狀態，並合併同一商品連結', () => {
    document.body.innerHTML = `
      <section>
        <article>
          <a href="https://tw.carousell.com/p/iphone-13-128g"><img alt="iPhone 13 128G" /></a>
          <a href="https://tw.carousell.com/p/iphone-13-128g"><h3>iPhone 13 128G</h3></a>
          <div>NT$4,200</div>
          <a href="https://tw.carousell.com/u/alice88/">alice88</a>
          <span>3天前</span>
        </article>
        <article>
          <a href="https://tw.carousell.com/p/old-phone"><h3>舊手機</h3></a>
          <div>$99999</div>
          <span>已售出</span>
          <span>10天前</span>
        </article>
        <article>
          <a href="/p/free-cable"><h3>充電線</h3></a>
          <div>免費</div>
          <span>昨天</span>
        </article>
      </section>
    `

    const listings = carousellAdapter.extractListings(document)
    expect(listings.map((listing) => listing.id)).toEqual(['iphone-13-128g', 'old-phone', 'free-cable'])
    expect(listings[0]).toMatchObject({
      platform: 'carousell',
      title: 'iPhone 13 128G',
      price: 4200,
      sellerId: 'alice88',
      sellerName: 'alice88',
      isSold: false,
      listedDaysAgo: 3,
    })
    expect(listings[1]).toMatchObject({
      price: 99999,
      sellerId: null,
      isSold: true,
      listedDaysAgo: 10,
    })
    expect(listings[2]).toMatchObject({ price: 0, isSold: false, listedDaysAgo: 1 })
    expect(listings[0]?.element.tagName).toBe('ARTICLE')
    expect(carousellAdapter.getBannerMountTarget(document)).toBe(document.body)
  })
})

describe('蝦皮解析', () => {
  it('從兩種商品網址取出 shopId 作為 sellerId，並辨識已售完', () => {
    document.body.innerHTML = `
      <div>
        <a href="https://shopee.tw/%E8%97%8D%E7%89%99%E8%80%B3%E6%A9%9F-i.223344.556677">
          <div data-testid="product-title">藍牙耳機</div>
          <span>$1,099</span>
        </a>
      </div>
      <div>
        <a href="https://shopee.tw/product/9988/7766">
          <div data-testid="product-title">充電線</div>
          <span>NT$99</span>
          <span>已售完</span>
        </a>
      </div>
    `

    const listings = shopeeAdapter.extractListings(document)
    expect(listings.map((listing) => [listing.id, listing.sellerId, listing.title, listing.price, listing.isSold])).toEqual(
      [
        ['223344.556677', '223344', '藍牙耳機', 1099, false],
        ['9988.7766', '9988', '充電線', 99, true],
      ],
    )
    expect(listings.every((listing) => listing.sellerName === null && listing.platform === 'shopee')).toBe(true)
  })
})

describe('Facebook Marketplace 解析', () => {
  it('抽出商品價格與標題，sellerId 維持 null，並辨識已售出', () => {
    document.body.innerHTML = `
      <div>
        <a href="https://www.facebook.com/marketplace/item/111222333/?ref=search">
          <span>NT$2,500</span><span>二手沙發</span>
        </a>
      </div>
      <div>
        <a href="https://m.facebook.com/marketplace/item/444555/">
          <span>$80</span><span>已售出</span><span>木桌</span>
        </a>
      </div>
    `

    const listings = facebookMarketplaceAdapter.extractListings(document)
    expect(listings).toHaveLength(2)
    expect(listings[0]).toMatchObject({
      id: '111222333',
      platform: 'facebook_marketplace',
      title: '二手沙發',
      price: 2500,
      sellerId: null,
      sellerName: null,
      isSold: false,
    })
    expect(listings[1]).toMatchObject({
      id: '444555',
      title: '木桌',
      price: 80,
      sellerId: null,
      isSold: true,
    })
  })
})

describe('Coupang 酷澎解析', () => {
  it('抽出商品價格與標題、去重同卡片多組商品連結，並辨識缺貨', () => {
    document.body.innerHTML = `
      <ul>
        <li>
          <a href="https://www.tw.coupang.com/vp/products/123456?itemId=111">
            <img alt="無線滑鼠 靜音版" />
          </a>
          <a href="https://www.tw.coupang.com/vp/products/123456?itemId=111">
            <h3>無線滑鼠 靜音版</h3>
          </a>
          <span>$499</span>
        </li>
        <li>
          <a href="/vp/products/789012?vendorItemId=222">
            <div>機械鍵盤</div>
            <span>NT$1,890</span>
            <span>缺貨</span>
          </a>
        </li>
      </ul>
    `

    const listings = coupangAdapter.extractListings(document)
    expect(listings).toHaveLength(2)
    expect(listings[0]).toMatchObject({
      id: '123456',
      platform: 'coupang',
      title: '無線滑鼠 靜音版',
      price: 499,
      sellerId: null,
      sellerName: null,
      isSold: false,
    })
    expect(listings[1]).toMatchObject({
      id: '789012',
      platform: 'coupang',
      title: '機械鍵盤',
      price: 1890,
      sellerId: null,
      sellerName: null,
      isSold: true,
    })
    expect(listings[0]?.element.tagName).toBe('LI')
    expect(coupangAdapter.getBannerMountTarget(document)).toBe(document.body)
  })

  it('支援台灣站 /products/{slug}-{id} 網址、跳過刪除線原價並忽略品牌館連結', () => {
    document.body.innerHTML = `
      <ul>
        <li>
          <a href="https://www.tw.coupang.com/np/products/brand-shop?brandId=99">HARIO 品牌館</a>
          <a href="https://www.tw.coupang.com/products/HARIO-V60-%E6%BF%BE%E6%9D%AF-638175705677879?itemId=111&vendorItemId=222">
            <h3>HARIO V60 濾杯</h3>
          </a>
          <del>$380</del>
          <s>$350</s>
          <span class="sales-price">$134</span>
        </li>
        <li>
          <a href="https://www.tw.coupang.com/np/products/brand-shop?brandId=100">純品牌館導流</a>
          <span>$999</span>
        </li>
      </ul>
    `

    const listings = coupangAdapter.extractListings(document)
    expect(listings).toHaveLength(1)
    expect(listings[0]).toMatchObject({
      id: '638175705677879',
      platform: 'coupang',
      title: 'HARIO V60 濾杯',
      price: 134,
      sellerId: null,
      sellerName: null,
      isSold: false,
    })
  })
})
