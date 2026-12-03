/**
 * DLabel 标签文件（.ddl / .xtc）导入：把 DLabel 的 XML 转成一段 ZPL，
 * 交给既有的 ZPL 导入管线落到设计对象上。
 *
 * 为什么走 ZPL 而不是直接造对象：图片要过 ^GFA、条码要过 ^BY/^BC/^BQ、
 * 文字要过 ^FB，这些转换既有导入器已经全部做过并测过；先拼 ZPL 再导入，
 * 等于复用同一套已验证的解析，无需在这里重造一遍属性映射。
 *
 * 格式事实（来自 2027 出货单里 3329 个真实文件的统计）：
 *  - 根元素 <DLabel …>，<paper w/h=毫米>，drawobj 平铺在 <labelobjects> 下；
 *  - itemtype 1=线、2=矩形/椭圆、5=文本、6=图片、8=条码/二维码、12=表格；
 *  - 坐标 l/t 与尺寸 w/h 都是毫米，1589 个文件里 itemtype 5 占九成。
 */

const ENTITIES: Record<string, string> = {
  '&quot;': '"',
  '&apos;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
};

function decodeEntities(s: string): string {
  return s.replace(/&(?:quot|apos|lt|gt|amp|#\d+|#x[0-9a-fA-F]+);/g, (m) => {
    const named = ENTITIES[m];
    if (named !== undefined) return named;
    const code = m.startsWith('&#x') ? parseInt(m.slice(3, -1), 16) : parseInt(m.slice(2, -1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : m;
  });
}

/** 属性表；大小写统一成小写键，值已解实体。 */
function attrs(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([A-Za-z_][\w:.-]*)\s*=\s*("[^"]*"|'[^']*')/g;
  for (const m of source.matchAll(re)) {
    const key = m[1];
    const raw = m[2];
    if (key && raw) out[key.toLowerCase()] = decodeEntities(raw.slice(1, -1));
  }
  return out;
}

const num = (v: string | undefined, fallback = 0): number => {
  const n = parseFloat(v ?? '');
  return Number.isFinite(n) ? n : fallback;
};

/** DLabel 的 printerdpi 换成 ZPLab 用的每毫米点数。 */
export function dpmmFromDpi(dpi: number): number {
  const known = { 203: 8, 300: 12, 600: 24 } as Record<number, number>;
  return known[dpi] ?? Math.max(1, Math.round(dpi / 25.4));
}

/** 内容嗅探：不看扩展名，只看是不是 DLabel XML。 */
export function isDlabelDocument(text: string): boolean {
  const head = text.replace(/^\uFEFF/, '').slice(0, 4096);
  return /<DLabel\b/.test(head) && /<paper\b/.test(text);
}

/** ^FD 数据里 ^ 与 ~ 是转义前缀，必须自身转义。 */
function fdEscape(s: string): string {
  return s.replace(/\^/g, '^^').replace(/~/g, '^~');
}

/** DLabel 的对齐码：0 左、1/4 居中、2 右、3 两端。 */
function justifyOf(code: string | undefined): 'L' | 'C' | 'R' {
  switch (code) {
    case '2': return 'R';
    case '1':
    case '4':
    case '3': return 'C';
    default: return 'L';
  }
}

/** 估算一行文字的宽度（点）。DLabel 的文字可以超出自己的框，用 ^FB 会被
 *  截断，所以居中/右对齐改为按估算宽度平移 ^FO，而不是交给固件换行。
 *  中日韩按方块字（字高≈字宽），西文按 0.52 倍高，空格再窄一点。 */
export function estimateTextWidthDots(content: string, fontHeightDots: number): number {
  let sum = 0;
  for (const ch of content) {
    if (ch === ' ') sum += fontHeightDots * 0.3;
    else if (/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/.test(ch)) sum += fontHeightDots;
    else sum += fontHeightDots * 0.52;
  }
  return Math.round(sum);
}

export interface DlabelToZplResult {
  zpl: string;
  /** 纸宽/纸高（毫米），用于给导入后的 labelConfig 兜底。 */
  widthMm: number;
  heightMm: number;
  dpmm: number;
  /** 转换时跳过的对象数（图片解码失败之类），调用方可以提示。 */
  skipped: number;
}

interface DrawObject {
  attrs: Record<string, string>;
  body: string;
}

/** 抽出所有 drawobj：属性串 + 元素体（自闭合时为空）。 */
function drawObjects(xml: string): DrawObject[] {
  const out: DrawObject[] = [];
  const re = /<drawobj\b([^>]*?)(\/>|>([\s\S]*?)<\/drawobj>)/g;
  for (const m of xml.matchAll(re)) {
    out.push({ attrs: attrs(m[1] ?? ''), body: m[3] ?? '' });
  }
  return out;
}

/** 文本对象里的 <text value="…"/> 逐个取出来再拼接。 */
function textValues(body: string, objAttrs: Record<string, string>): string {
  const values: string[] = [];
  for (const m of body.matchAll(/<text\b([^>]*?)\/?>/g)) {
    const a = attrs(m[1] ?? '');
    if (a['value'] != null) values.push(a['value']);
  }
  if (!values.length && objAttrs['value'] != null) values.push(objAttrs['value'] ?? '');
  return values.join('');
}

/** 表格：DLabel 把每格几何塞进 formDataJson（已实体转义的 JSON）。 */
interface TableCell {
  text: string;
  cellW: number;
  cellH: number;
  spanCols: number;
  spanRows: number;
}

function tableCells(formDataJson: string, rows: number, cols: number): TableCell[][] {
  const grid: TableCell[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ text: '', cellW: 0, cellH: 0, spanCols: 1, spanRows: 1 })),
  );
  if (!formDataJson) return grid;
  let parsed: unknown;
  try {
    parsed = JSON.parse(formDataJson);
  } catch {
    return grid;
  }
  if (!Array.isArray(parsed)) return grid;
  parsed.slice(0, rows).forEach((row, r) => {
    const datas = (row as { datas?: unknown[] })?.datas;
    if (!Array.isArray(datas)) return;
    datas.slice(0, cols).forEach((cell, c) => {
      const data = (cell ?? {}) as Record<string, unknown>;
      const list = Array.isArray(data['textList']) ? (data['textList'] as Record<string, unknown>[]) : [];
      const text = list.map((t) => String(t['text'] ?? '')).join('');
      const spanCols = Math.max(1, Math.round(num(String(data['crossColumns'] ?? 1), 1)));
      const spanRows = Math.max(1, Math.round(num(String(data['crossRows'] ?? 1), 1)));
      const w = num(String(data['itemScaleWidth'] ?? data['itemCombineScaleWidth'] ?? 0));
      const h = num(String(data['itemScaleHeight'] ?? data['itemCombineScaleHeight'] ?? 0));
      const row = grid[r];
      if (row) row[c] = { text, cellW: w, cellH: h, spanCols, spanRows };
    });
  });
  return grid;
}

/** 表格格子里允许的行数：按估算宽度除以格宽，最多 4 行，再多的就裁。 */
function cellBlockLines(content: string, blockWidthDots: number, fontHeightDots: number): number {
  if (blockWidthDots <= 0) return 1;
  const width = estimateTextWidthDots(content, fontHeightDots);
  return Math.max(1, Math.min(4, Math.ceil(width / blockWidthDots)));
}

/**
 * 把 DLabel XML 转成 ZPL。
 * 内嵌图片（itemtype 6）要靠 canvas 解码，同步路径里做不了，直接跳过后计入
 * skipped；真实语料里 3329 个文件没有一张内嵌图，故不做异步化。
 */
export function dlabelToZpl(xml: string, opts?: { dpmmFallback?: number }): DlabelToZplResult {
  const clean = xml.replace(/^\uFEFF/, '');
  const paperMatch = /<paper\b([^>]*)>/.exec(clean);
  const paper = paperMatch ? attrs(paperMatch[1] ?? '') : {};
  const widthMm = Math.min(500, Math.max(5, num(paper['w'] ?? paper['width'], 100)));
  const heightMm = Math.min(500, Math.max(5, num(paper['h'] ?? paper['height'], 60)));
  const dpi = num(paper['printerdpi'], 203) || 203;
  const dpmm = dpmmFromDpi(dpi) || opts?.dpmmFallback || 8;
  const dots = (mm: number) => Math.round(mm * dpmm);

  const lines: string[] = ['^XA', `^PW${dots(widthMm)}`, `^LL${dots(heightMm)}`, '^CI28'];
  let skipped = 0;

  const objects = drawObjects(clean).sort(
    (a, b) => num(a.attrs['zvalue']) - num(b.attrs['zvalue']),
  );

  for (const obj of objects) {
    const a = obj.attrs;
    const type = a['itemtype'];
    const x = dots(num(a['l']));
    const y = dots(num(a['t']));
    const w = dots(Math.abs(num(a['w'])));
    const h = dots(Math.abs(num(a['h'])));
    const lineDots = Math.max(1, Math.round(num(a['linewidth'], 0.3) * dpmm));

    if (type === '5') {
      const content = textValues(obj.body, a);
      if (!content) continue;
      const fontMm = a['fontsizemm'] ? num(a['fontsizemm']) : num(a['fontsize'], 10) * 0.35;
      const fh = Math.max(6, dots(fontMm));
      const justify = justifyOf(a['alignment']);
      // 不用 ^FB：它会按框宽换行并裁掉溢出的字，而 DLabel 的文字是可以超出框的。
      // 居中/右对齐改成按估算宽度平移左上角。
      let fieldX = x;
      if (justify !== 'L' && w > 0) {
        const textW = estimateTextWidthDots(content, fh);
        const slack = w - textW;
        fieldX = x + (justify === 'C' ? Math.round(slack / 2) : Math.round(slack));
      }
      let field = `^FO${fieldX},${y}^A0N,${fh},0`;
      if (a['blackground'] === 'true') field = `${field}^FR`;
      lines.push(`${field}^FD${fdEscape(content)}^FS`);
      continue;
    }

    if (type === '1') {
      // DLabel 线：起点 + 长度 + 角度（度），只存毫米。
      const sx = dots(num(a['linestartx'] ?? a['l']));
      const sy = dots(num(a['linestarty'] ?? a['t']));
      const len = Math.max(1, dots(num(a['linelength'], num(a['w'], 0))));
      const deg = ((num(a['linedegree']) % 360) + 360) % 360;
      const snap = (v: number) => (Math.abs(v) < 0.5 || Math.abs(v - 360) < 0.5 ? 0 : Math.abs(v - 90) < 0.5 ? 90 : v);
      const angle = snap(deg);
      if (angle === 0) lines.push(`^FO${sx},${sy}^GB${len},${lineDots},${lineDots},B,0^FS`);
      else if (angle === 90) lines.push(`^FO${sx},${sy}^GB${lineDots},${len},${lineDots},B,0^FS`);
      else {
        const dx = Math.round(len * Math.cos((angle * Math.PI) / 180));
        const dy = Math.round(len * Math.sin((angle * Math.PI) / 180));
        lines.push(`^FO${sx},${sy}^GD${Math.abs(dx) || lineDots},${Math.abs(dy) || lineDots},${lineDots},B,R^FS`);
      }
      continue;
    }

    if (type === '2') {
      if (w < 1 && h < 1) continue;
      // 只有 blackout="1" 才是实心块。colorflag 在真实语料里从不出现（600 个样本中
      // 一次 colorflag>0 都没有），拿它判定填充会把整块空心框涂成黑，直接忽略。
      const filled = a['blackout'] === '1';
      const ellipse = num(a['radius']) > 0;
      const thickness = filled ? Math.min(w || lineDots, h || lineDots) : lineDots;
      const rounding = ellipse ? 8 : 0;
      lines.push(`^FO${x},${y}^GB${Math.max(1, w)},${Math.max(1, h)},${Math.max(1, thickness)},B,${rounding}^FS`);
      continue;
    }

    if (type === '8') {
      const content = textValues(obj.body, a);
      if (!content) continue;
      const bt = (a['barcodetype'] ?? 'CODE128').toUpperCase();
      if (bt.includes('QR')) {
        // 模块数按内容估一版 QR（21 + 4*版本），再用元素尺寸反推点大小。
        const version = Math.min(20, Math.max(1, Math.ceil((content.length - 14) / 10)));
        const modules = 21 + 4 * version;
        const side = Math.min(w || 100, h || 100);
        const mag = Math.max(1, Math.min(10, Math.round(side / modules) || 2));
        lines.push(`^FO${x},${y}^BQN,2,${mag}^FDLA,${fdEscape(content)}^FS`);
      } else {
        const bh = Math.max(8, h || 40);
        const cmd =
          bt.includes('EAN13') ? `^BEN,${bh},Y` :
          bt.includes('EAN8') ? `^B8N,${bh},Y` :
          bt.includes('UPC') ? `^BUN,${bh},Y` :
          bt.includes('39') ? `^B3N,N,${bh},Y,N` :
          bt.includes('ITF') || bt.includes('2OF5') ? `^B2N,${bh},Y,N` :
          bt.includes('CODABAR') ? `^BKN,${bh},Y,N` :
          `^BCN,${bh},Y,N,N`;
        lines.push(`^FO${x},${y}^BY2,3,${bh}${cmd}^FD${fdEscape(content)}^FS`);
      }
      continue;
    }

    if (type === '6') {
      // 内嵌图需要 canvas 解码（异步），打开路径是同步的：这里只记数，
      // 其余对象照常转换，用户看到的是"图没带过来"，而不是整页打不开。
      skipped += 1;
      continue;
    }

    if (type === '12') {
      const rows = Math.max(1, Math.min(30, Math.round(num(a['row'], 1))));
      const cols = Math.max(1, Math.min(30, Math.round(num(a['column'], 1))));
      const cells = tableCells(a['formdatajson'] ?? '', rows, cols);
      const cellAt = (r: number, c: number): TableCell =>
        cells[r]?.[c] ?? { text: '', cellW: 0, cellH: 0, spanCols: 1, spanRows: 1 };
      const border = Math.max(1, Math.round(num(a['tablelinewidth'], 0.3) * dpmm));
      const cellFont = Math.max(6, dots(num(a['cellfontsize'], 3.5)));

      // 列宽：只统计不跨列的格子，再按合并格把宽度摊到它覆盖的那几列。
      const colW: number[] = [];
      for (let c = 0; c < cols; c += 1) {
        let sum = 0;
        for (let r = 0; r < rows; r += 1) {
          const cell = cellAt(r, c);
          if (cell.spanCols === 1) sum += cell.cellW;
        }
        colW.push(sum > 0 ? sum : 0);
      }
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const cell = cellAt(r, c);
          if (cell.spanCols > 1 && cell.cellW > 0) {
            const share = cell.cellW / cell.spanCols;
            for (let k = 0; k < cell.spanCols && c + k < cols; k += 1) {
              colW[c + k] = Math.max(colW[c + k] ?? 0, share);
            }
          }
        }
      }
      const fallbackCol = cols > 0 ? (w / dpmm) / cols : 10;
      for (let c = 0; c < cols; c += 1) if (!colW[c]) colW[c] = fallbackCol;
      const colTotal = colW.reduce((sum, v) => sum + v, 0);
      const scaleW = colTotal > 0 ? w / dpmm / colTotal : 1;
      const colEdges: number[] = [0];
      for (const cw of colW) colEdges.push((colEdges[colEdges.length - 1] ?? 0) + cw * scaleW);

      const fallbackRow = rows > 0 ? (h || 200) / rows / dpmm : 10;
      const rowEdges: number[] = [0];
      for (let r = 0; r < rows; r += 1) {
        const cell = cellAt(r, 0);
        const rh = cell.cellH > 0 ? cell.cellH : fallbackRow;
        rowEdges.push((rowEdges[rowEdges.length - 1] ?? 0) + rh);
      }

      // 合并区域内部那条网格线不画，否则合并格会被切成小格。
      const merged: boolean[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => false));
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const cell = cellAt(r, c);
          if (cell.spanCols > 1 || cell.spanRows > 1) {
            for (let dr = 0; dr < cell.spanRows && r + dr < rows; dr += 1) {
              for (let dc = 0; dc < cell.spanCols && c + dc < cols; dc += 1) {
                const target = merged[r + dr];
                if ((dr || dc) && target) target[c + dc] = true;
              }
            }
          }
        }
      }
      const isMerged = (r: number, c: number): boolean => merged[r]?.[c] ?? false;

      for (let r = 0; r <= rows; r += 1) {
        const yy = y + Math.round((rowEdges[r] ?? 0) * dpmm);
        for (let c = 0; c < cols; c += 1) {
          if (r > 0 && r < rows && isMerged(r, c) && isMerged(r - 1, c)) continue;
          const x0 = x + Math.round((colEdges[c] ?? 0) * dpmm);
          const lenX = Math.round(((colEdges[c + 1] ?? 0) - (colEdges[c] ?? 0)) * dpmm);
          if (lenX > 0) lines.push(`^FO${x0},${yy}^GB${lenX},${border},${border},B,0^FS`);
        }
      }
      for (let c = 0; c <= cols; c += 1) {
        const xx = x + Math.round((colEdges[c] ?? 0) * dpmm);
        for (let r = 0; r < rows; r += 1) {
          if (c > 0 && c < cols && isMerged(r, c) && isMerged(r, c - 1)) continue;
          const y0 = y + Math.round((rowEdges[r] ?? 0) * dpmm);
          const lenY = Math.round(((rowEdges[r + 1] ?? 0) - (rowEdges[r] ?? 0)) * dpmm);
          if (lenY > 0) lines.push(`^FO${xx},${y0}^GB${border},${lenY},${border},B,0^FS`);
        }
      }

      // 每格文字：只画合并区的左上格，按格宽居中。
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if (isMerged(r, c)) continue;
          const cell = cellAt(r, c);
          if (!cell.text) continue;
          const cellX = x + Math.round((colEdges[c] ?? 0) * dpmm);
          const cellY = y + Math.round((rowEdges[r] ?? 0) * dpmm);
          const spanW = Math.round(((colEdges[c + cell.spanCols] ?? 0) - (colEdges[c] ?? 0)) * dpmm);
          const spanH = Math.round(((rowEdges[r + cell.spanRows] ?? 0) - (rowEdges[r] ?? 0)) * dpmm);
          const textY = cellY + Math.max(0, Math.round((spanH - cellFont) / 2));
          const innerW = Math.max(1, spanW - border * 2);
          const linesNeeded = cellBlockLines(cell.text, innerW, cellFont);
          lines.push(
            `^FO${cellX + border},${textY}^A0N,${cellFont},0^FB${innerW},${linesNeeded},0,C,0^FD${fdEscape(cell.text)}^FS`,
          );
        }
      }
      continue;
    }

    // 未知对象里如果带文字就保留成文本，避免整页空白。
    const fallback = textValues(obj.body, a);
    if (fallback) {
      const fh = Math.max(6, dots(num(a['fontsizemm'] ?? a['fontsize'], 3) * 0.35));
      lines.push(`^FO${x},${y}^A0N,${fh},0^FD${fdEscape(fallback)}^FS`);
    } else {
      skipped += 1;
    }
  }

  lines.push('^XZ');
  return { zpl: lines.join('\n'), widthMm, heightMm, dpmm, skipped };
}
