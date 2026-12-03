import { describe, it, expect } from 'vitest';
import { dlabelToZpl, dpmmFromDpi, isDlabelDocument } from './dlabelImport';
import { classifyLabelFile } from './openLabelFile';
import { importZplText } from '@zplab/core/lib/zplImportService';

const wrap = (paper: string, objects: string) => `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<DLabel source="pc" version="3.2.5" previewimage="">
 <paper ${paper}>
  <labelobjects>
${objects}
  </labelobjects>
  <sharedfields><fieldlist/></sharedfields>
 </paper>
</DLabel>`;

 const text = (attrs: string, value: string) => `   <drawobj ${attrs} itemtype="5" alignment="4" fontfamily="微软雅黑" fontsize="14">
    <textlist><text value="${value}" /></textlist>
   </drawobj>`;

describe('isDlabelDocument / classifyLabelFile', () => {
  it('recognises DLabel XML and routes it to the dlabel branch', () => {
    const xml = wrap('w="100" h="70" printerdpi="203"', '');
    expect(isDlabelDocument(xml)).toBe(true);
    expect(classifyLabelFile(xml)).toBe('dlabel');
  });

  it('leaves plain ZPL and JSON alone', () => {
    expect(classifyLabelFile('^XA^FDx^FS^XZ')).toBe('zpl');
    expect(classifyLabelFile('{"version":1}')).toBe('design');
  });

  it('ignores an XML file that is not DLabel', () => {
    expect(isDlabelDocument('<?xml version="1.0"?><svg/>')).toBe(false);
  });
});

describe('dpmmFromDpi', () => {
  it('maps the three label-printer resolutions', () => {
    expect(dpmmFromDpi(203)).toBe(8);
    expect(dpmmFromDpi(300)).toBe(12);
    expect(dpmmFromDpi(600)).toBe(24);
  });
});

describe('dlabelToZpl', () => {
  it('emits label size and a text field in printer dots', () => {
    const xml = wrap(
      'w="100" h="70" printerdpi="203"',
      text('l="10" t="5" w="80" h="6"', '苏州正亚新材料'),
    );
    const r = dlabelToZpl(xml);
    expect(r.widthMm).toBe(100);
    expect(r.heightMm).toBe(70);
    expect(r.dpmm).toBe(8);
    const zpl = r.zpl;
    expect(zpl).toContain('^PW800');
    expect(zpl).toContain('^LL560');
    // t=5mm → 40 dots；x 被居中偏移过，见下一条
    expect(zpl).toContain(',40^A0N,39,0');
    // fontsize 14 → 4.9mm → 39 dots
    expect(zpl).toContain('^A0N,39,0');
    // 居中靠按估算字宽平移 ^FO（7 个方块字 ≈ 273 点，80mm 框 640 点 → 左移居中 +184）
    expect(zpl).toContain('^FO264,40');
    // 不再用会按框宽裁字的 ^FB
    expect(zpl).not.toContain('^FB');
    expect(zpl).toContain('^FD苏州正亚新材料^FS');
    expect(r.skipped).toBe(0);
  });

  it('escapes caret and tilde in field data', () => {
    const xml = wrap(
      'w="50" h="40" printerdpi="203"',
      text('l="1" t="1" w="40" h="5"', 'A^B~C'),
    );
    expect(dlabelToZpl(xml).zpl).toContain('^FDA^^B^~C^FS');
  });

  it('turns a zero-degree line into a thin box', () => {
    const xml = wrap(
      'w="100" h="70" printerdpi="203"',
      '<drawobj l="3.26" t="17.54" w="92.94" h="0" itemtype="1" linestartx="3.26" linestarty="17.54" linelength="92.94" linedegree="0" linewidth="2"/>',
    );
    const zpl = dlabelToZpl(xml).zpl;
    // 92.94mm → 743 dots, 2mm line → 16 dots
    expect(zpl).toContain('^FO26,140^GB744,16,16,B,0^FS');
  });

  it('draws a table grid and its cell text', () => {
    const formData = JSON.stringify([
      { datas: [{ textList: [{ text: '型号' }], crossColumns: 1, crossRows: 1, itemScaleWidth: 40, itemScaleHeight: 8 }] },
      { datas: [{ textList: [{ text: 'YY-5006' }], crossColumns: 1, crossRows: 1, itemScaleWidth: 40, itemScaleHeight: 8 }] },
    ]).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const xml = wrap(
      'w="100" h="70" printerdpi="203"',
      `   <drawobj l="5" t="5" w="40" h="16" itemtype="12" row="2" column="1" tablelinewidth="0.3" formDataJson="${formData}"/>`,
    );
    const zpl = dlabelToZpl(xml).zpl;
    expect(zpl).toContain('^FD型号^FS');
    expect(zpl).toContain('^FDYY-5006^FS');
    // 2 行 1 列：3 条横线 + 每行 2 条竖线 = 7 段
    const boxes = zpl.split('^GB').length - 1;
    expect(boxes).toBe(7);
  });

  it('encodes a QR field with a magnification fit to the box', () => {
    const xml = wrap(
      'w="50" h="40" printerdpi="203"',
      `   <drawobj l="30" t="10" w="20" h="20" itemtype="8" barcodetype="QR_CODE" level="M"><textlist><text value="ABC123" /></textlist></drawobj>`,
    );
    const zpl = dlabelToZpl(xml).zpl;
    expect(zpl).toContain('^BQN,2,6^FDLA,ABC123^FS');
  });

  it('produces ZPL the app importer accepts as objects', () => {
    const xml = wrap(
      'w="100" h="70" printerdpi="203"',
      `${text('l="10" t="5" w="80" h="6"', '型号：YY-5006')}
   <drawobj l="3.26" t="17.54" w="92.94" h="0" itemtype="1" linestartx="3.26" linestarty="17.54" linelength="92.94" linedegree="0" linewidth="2"/>`,
    );
    const converted = dlabelToZpl(xml);
    const imported = importZplText(converted.zpl, converted.dpmm);
    const objects = imported.pages[0]?.objects ?? [];
    expect(objects.some((o) => o.type === 'text' && (o.props as { content?: string }).content?.includes('YY-5006'))).toBe(true);
    expect(objects.some((o) => o.type === 'line')).toBe(true);
    expect(imported.labelConfig.widthMm).toBe(100);
    expect(imported.labelConfig.heightMm).toBe(70);
  });
});
