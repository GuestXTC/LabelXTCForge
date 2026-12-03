import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('./systemFonts', () => ({
  listSystemFonts: vi.fn(),
}));

import { listSystemFonts } from './systemFonts';
import { curatedSystemFonts } from './systemFontPick';

const font = (family: string, style: string, file_name: string) => ({
  family,
  style,
  path: `C:\\Windows\\Fonts\\${file_name}`,
  file_name,
  bytes: 1000,
  restricted: false,
  variable: false,
});

describe('curatedSystemFonts', () => {
  beforeEach(() => {
    vi.mocked(listSystemFonts).mockResolvedValue([
      font('Arial', 'Regular', 'arial.ttf'),
      font('Arial', 'Bold', 'arialbd.ttf'),
      font('Consolas', 'Regular', 'consola.ttf'),
      font('Microsoft YaHei', 'Regular', 'msyh.ttc'),
      font('宋体', 'Regular', 'simsun.ttc'),
      font('SimHei', 'Regular', 'simhei.ttf'),
      font('Wingdings', 'Regular', 'wingding.ttf'),
      font('Batangkai', 'Regular', 'batang.ttf'),
    ] as never);
  });

  it('只留这五种，且顺序固定', async () => {
    const got = await curatedSystemFonts();
    expect(got.map((f) => f.family)).toEqual([
      'Microsoft YaHei',
      'SimHei',
      '宋体',
      'Arial',
      'Consolas',
    ]);
  });

  it('没装的字体不占位', async () => {
    vi.mocked(listSystemFonts).mockResolvedValue([font('Arial', 'Regular', 'arial.ttf')] as never);
    const got = await curatedSystemFonts();
    expect(got.map((f) => f.file_name)).toEqual(['arial.ttf']);
  });
});
