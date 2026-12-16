import { ar } from './locales/ar'
import { en } from './locales/en'
import { es } from './locales/es'
import { fr } from './locales/fr'
import { hi } from './locales/hi'
import { ja } from './locales/ja'
import { ptBR } from './locales/pt-BR'
import { ru } from './locales/ru'
import { zhCN } from './locales/zh-CN'
import { zhTW } from './locales/zh-TW'

/** 支援的介面語系識別碼（BCP 47） */
export type LocaleId = 'en' | 'zh-TW' | 'zh-CN' | 'es' | 'hi' | 'ar' | 'pt-BR' | 'fr' | 'ru' | 'ja'

/** 所有翻譯鍵；以英文訊息為唯一來源 */
export type MessageKey = keyof typeof en

/** 單一語系的完整訊息表；每個語系都必須定義每一個鍵 */
export type Messages = Record<MessageKey, string>

/** 全部語系訊息表 */
export const MESSAGES: Readonly<Record<LocaleId, Messages>> = {
  en,
  'zh-TW': zhTW,
  'zh-CN': zhCN,
  es,
  hi,
  ar,
  'pt-BR': ptBR,
  fr,
  ru,
  ja,
}
