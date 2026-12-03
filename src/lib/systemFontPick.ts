import { MAX_FONT_BYTES, loadFontBytes } from '@zplab/core/lib/fontCache';
import { listSystemFonts, readSystemFont, type SystemFont } from './systemFonts';

/** .ttc/.fon 里 .fon 前端载不进 FontFace；.ttc 由后端拆出第一个字面后就能用。 */
const USABLE_RE = /\.(ttf|otf|ttc)$/i;

/**
 * Windows 已安装的字体里可用的那些：TrueType/OpenType 单文件、字节数在字体缓存上限
 * 内、且不是授权受限的系统保留字体。按字族名排序，同一字族的不同字重并排显示。
 */
export async function usableSystemFonts(): Promise<SystemFont[]> {
  try {
    const all = await listSystemFonts();
    return all
      .filter((f) => USABLE_RE.test(f.file_name) && !f.restricted && !f.variable && f.bytes <= MAX_FONT_BYTES)
      .sort((a, b) => a.family.localeCompare(b.family) || a.file_name.localeCompare(b.file_name));
  } catch {
    return [];
  }
}

/**
 * 下拉里只放这五种常用字体，不再枚举整台机器的字体。
 * 每项按「字体文件名 → 字族名 + Regular」两档匹配，装了才出现；
 * 顺序固定为：微软雅黑、黑体、宋体、Arial、Consolas。
 */
const CURATED_FONTS: readonly { family: string; file: string }[] = [
  { family: 'Microsoft YaHei', file: 'msyh.ttc' },
  { family: 'SimHei', file: 'simhei.ttf' },
  { family: 'SimSun', file: 'simsun.ttc' },
  { family: 'Arial', file: 'arial.ttf' },
  { family: 'Consolas', file: 'consola.ttf' },
];

export async function curatedSystemFonts(): Promise<SystemFont[]> {
  const all = await usableSystemFonts();
  const out: SystemFont[] = [];
  for (const want of CURATED_FONTS) {
    const byFile = all.find((f) => f.file_name.toLowerCase() === want.file.toLowerCase());
    if (byFile) {
      out.push(byFile);
      continue;
    }
    const normed = (s: string) => s.replace(/[\s\-_]/g, '').toLowerCase();
    const byFamily = all.find(
      (f) => normed(f.family) === normed(want.family) && (!f.style || f.style === 'Regular'),
    );
    if (byFamily) out.push(byFamily);
  }
  return out;
}

/** 下拉里用 `sys:` 前缀把系统字体和 ^A 内置字体 id 分开；值里带的是字体文件路径。 */
export const SYSTEM_FONT_PREFIX = 'sys:';

export function systemFontValue(f: SystemFont): string {
  return `${SYSTEM_FONT_PREFIX}${f.path}`;
}

export function parseSystemFontValue(value: string, fonts: readonly SystemFont[]): SystemFont | undefined {
  if (!value.startsWith(SYSTEM_FONT_PREFIX)) return undefined;
  const path = value.slice(SYSTEM_FONT_PREFIX.length);
  return fonts.find((f) => f.path === path);
}

/**
 * 选中系统字体后把字节送进字体缓存：画布/PDF 预览立刻用上这个字形，同时对象里记下
 * 字体文件名（走既有 ^A@ 文件名通道，和手动上传字体的行为一致）。
 */
export async function loadSystemFont(font: SystemFont): Promise<void> {
  const bytes = await readSystemFont(font.path);
  await loadFontBytes(bytes, font.file_name);
}

/** 打开模板时要同步挑字体（调用方不等异步），所以列表在启动时预取一份。 */
let cache: SystemFont[] = [];

export async function prefetchSystemFonts(): Promise<void> {
  if (cache.length > 0) return;
  cache = await usableSystemFonts();
}

/** 中文字族的候选顺序（含 Windows 字体家族名与文件名两套写法）。 */
const CJK_FALLBACKS = [
  'microsoftyahei',
  '微软雅黑',
  'dengxian',
  '等线',
  'deng',
  'simhei',
  '黑体',
  'notosanssc',
  'sourcehansanssc',
  'microsoftjhenghei',
  'arialunicodems',
  'stsong',
  'fangsong',
  'simsun',
  '宋体',
];

/** 家族名归一化：忽略大小写、空格和连字符，中文按原样比较。 */
const norm = (s: string) => s.replace(/[\s\-_]/g, '').toLowerCase();

/**
 * ZPL 的 ^A 表达不了字族，导入后按系统字体挑一个顶上。
 * 这里挑一个本机可用的字体文件顶上去：先精确匹配字族，再按中文黑体的常见替代顺序。
 */
export function findSystemFontFor(families: readonly string[]): SystemFont | undefined {
  for (const fam of families) {
    const want = norm(fam);
    const hit = cache.find((f) => norm(f.family) === want);
    if (hit) return hit;
  }
  for (const fb of CJK_FALLBACKS) {
    const want = norm(fb);
    const hit = cache.find((f) => norm(f.family) === want);
    if (hit) return hit;
  }
  // 再按文件名认：中文黑体/宋体的文件名（msyh.ttc、Deng.ttf、simhei.ttf…）比家族名更好认。
  const byFile = cache.find((f) => /msyh|deng|simhei|simsun|sourcehan|noto|msjh|hei/i.test(f.file_name));
  if (byFile) return byFile;
  // 最后一档：家族名本身就是中文的字体。
  return cache.find((f) => /[\u4e00-\u9fa5]/.test(f.family)) ?? undefined;
}
