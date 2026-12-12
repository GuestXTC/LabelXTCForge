/**
 * Strings for the image dither control. Hand-written in the three languages
 * this fork maintains (same rule as `shapeNames`); other locales fall back to
 * English instead of carrying a machine translation of a rendering term.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  dither: {
    en: 'Dithering',
    'zh-hans': '抖动',
    'zh-hant': '抖動',
  },
  ditherNone: {
    en: 'Threshold',
    'zh-hans': '阈值（无抖动）',
    'zh-hant': '閾值（無抖動）',
  },
  ditherFloyd: {
    en: 'Error diffusion',
    'zh-hans': '误差扩散',
    'zh-hant': '誤差擴散',
  },
  ditherOrdered: {
    en: 'Ordered 4×4',
    'zh-hans': '有序 4×4',
    'zh-hant': '有序 4×4',
  },
  ditherHint: {
    en: 'Photos and gradients: error diffusion. Line art and logos: threshold.',
    'zh-hans': '照片/渐变用误差扩散；线条、Logo 用阈值。',
    'zh-hant': '照片/漸變用誤差擴散；線條、Logo 用閾值。',
  },
} satisfies Record<string, Tri>;

export type ImageStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function imageStrings(locale: string): ImageStrings {
  const out = {} as ImageStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
