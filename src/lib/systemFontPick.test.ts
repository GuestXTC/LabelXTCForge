import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('./systemFonts', () => ({
  listSystemFonts: vi.fn(),
}));

import { listSystemFonts } from './systemFonts';
import { curatedSystemFonts, fontDisplayName } from './systemFontPick';

const font = (family: string, style: string, file_name: string, bundled = false) => ({
  family,
  style,
  path: bundled ? `C:\\App\\fonts\\${file_name}` : `C:\\Windows\\Fonts\\${file_name}`,
  file_name,
  bytes: 1000,
  restricted: false,
  variable: false,
  bundled,
});

describe('curatedSystemFonts', () => {
  beforeEach(() => {
    vi.mocked(listSystemFonts).mockResolvedValue([
      font('Arial', 'Regular', 'arial.ttf'),
      font('Microsoft YaHei', 'Regular', 'msyh.ttc'),
      font('SimHei', 'Regular', 'simhei.ttf'),
    ] as never);
  });

  it('没有内置字体时才退回本机常见字体', async () => {
    const got = await curatedSystemFonts();
    expect(got.map((f) => f.file_name)).toEqual(['msyh.ttc', 'simhei.ttf', 'arial.ttf']);
  });

  it('有内置字体时只列内置的，并按固定字重顺序', async () => {
    vi.mocked(listSystemFonts).mockResolvedValue([
      font('Arial', 'Regular', 'arial.ttf'),
      font('Noto Sans SC', 'Bold', 'NotoSansSC-Bold.otf', true),
      font('Noto Sans SC', 'Regular', 'NotoSansSC-Regular.otf', true),
      font('Noto Sans SC', 'Medium', 'NotoSansSC-Medium.otf', true),
      font('Smiley Sans', 'Oblique', 'SmileySans-Oblique.ttf', true),
    ] as never);
    const got = await curatedSystemFonts();
    expect(got.map((f) => f.file_name)).toEqual([
      'NotoSansSC-Regular.otf',
      'NotoSansSC-Medium.otf',
      'NotoSansSC-Bold.otf',
      'SmileySans-Oblique.ttf',
    ]);
  });

  it('内置字体用中文名，其它用字族名', () => {
    expect(fontDisplayName(font('Noto Sans SC', 'Medium', 'NotoSansSC-Medium.otf', true))).toBe('思源黑体 Medium');
    expect(fontDisplayName(font('Arial', 'Regular', 'arial.ttf'))).toBe('Arial');
  });
});
