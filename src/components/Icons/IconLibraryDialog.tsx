import { useState } from 'react';
import { newId } from '@zplab/core/lib/ids';
import { putImage } from '@zplab/core/lib/imageCache';
import { useLabelStore, currentPageLabel } from '../../store/labelStore';
import { LIBRARY_ICONS, type LibraryIcon } from '../../registry/iconLibrary';

interface IconText { title: string; hint: string; close: string }

const FALLBACK: IconText = { title: 'Icon library', hint: 'Click an icon to insert it as a printable image.', close: 'Close' };

const TEXT: Record<string, IconText> = {
  en: { title: 'Icon library', hint: 'Click an icon to insert it as a printable image.', close: 'Close' },
  'zh-hans': { title: '图标库', hint: '点一个图标，按目标 dpi 栅格化后作为图片插入。', close: '关闭' },
  'zh-hant': { title: '圖示庫', hint: '點一個圖示，按目標 dpi 柵格化後作為圖片插入。', close: '關閉' },
};

const svgOf = (icon: LibraryIcon): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="256" height="256">` +
  `<rect width="24" height="24" fill="#fff"/>` +
  `<path d="${icon.d}" fill="none" stroke="#000" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>` +
  `</svg>`;

const rasterize = (icon: LibraryIcon): Promise<string> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('canvas unavailable'));
        return;
      }
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 256, 256);
      ctx.drawImage(img, 0, 0, 256, 256);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('icon failed to render'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgOf(icon))}`;
  });

/** Rasterise one icon and insert it centred on the current page. */
async function insertIcon(icon: LibraryIcon): Promise<void> {
  const dataUrl = await rasterize(icon);
  const imageId = newId();
  putImage({ id: imageId, name: `icon-${icon.id}.png`, dataUrl, width: 256, height: 256 });
  const s = useLabelStore.getState();
  const label = currentPageLabel(s);
  const dpmm = label.dpmm || 8;
  const widthDots = Math.round(10 * dpmm);
  s.addObject(
    'image',
    {
      x: Math.round((label.widthMm * dpmm - widthDots) / 2),
      y: Math.round((label.heightMm * dpmm - widthDots) / 2),
    },
    { imageId, widthDots, threshold: 128 },
  );
}

export function IconLibraryDialog({ onClose }: { onClose: () => void }) {
  const locale = useLabelStore((s) => s.locale);
  const t = TEXT[locale] ?? FALLBACK;
  const [busy, setBusy] = useState('');

  const insert = (icon: LibraryIcon) => {
    if (busy) return;
    setBusy(icon.id);
    void insertIcon(icon)
      .then(onClose, () => undefined)
      .finally(() => setBusy(''));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="flex max-h-[80vh] w-[560px] max-w-[94vw] flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={t.title}
      >
        <div className="flex items-start justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-medium text-text">{t.title}</h2>
            <p className="mt-0.5 text-[11px] text-muted">{t.hint}</p>
          </div>
          <button type="button" className="rounded px-2 py-1 text-xs text-muted hover:bg-hover hover:text-text" onClick={onClose}>
            {t.close}
          </button>
        </div>
        <div className="grid grid-cols-6 gap-2 overflow-y-auto p-4">
          {LIBRARY_ICONS.map((icon) => (
            <button
              key={icon.id}
              type="button"
              disabled={busy !== ''}
              onClick={() => void insert(icon)}
              title={locale.startsWith('zh') ? icon.zh : icon.en}
              className={`flex flex-col items-center gap-1 rounded border p-2 text-muted hover:border-accent hover:text-accent disabled:opacity-40 ${
                busy === icon.id ? 'border-accent text-accent' : 'border-border'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d={icon.d} />
              </svg>
              <span className="w-full truncate text-[9px] leading-tight">{locale.startsWith('zh') ? icon.zh : icon.en}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

