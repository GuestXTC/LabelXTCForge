import { PlusIcon, MinusIcon, ArrowsPointingOutIcon } from "@heroicons/react/16/solid";
import { useLabelStore } from "../../store/labelStore";
import { useChrome } from "../../hooks/useChrome";

/** 画布右下角的缩放胶囊（仿驰腾）：100% + 拖拽条 + 放大/缩小/适应。 */
export function ZoomPill() {
  const c = useChrome();
  const canvas = useLabelStore((s) => s.canvasSettings);
  const setCanvasSettings = useLabelStore((s) => s.setCanvasSettings);
  const zoom = canvas.zoom;

  const set = (v: number) => setCanvasSettings({ zoom: Math.min(4, Math.max(0.2, Math.round(v * 100) / 100)) });

  return (
    <div className="pointer-events-auto absolute bottom-3 right-3 z-10 flex items-center gap-2 rounded-full border border-border bg-surface px-2 py-1 shadow-[0_2px_8px_rgba(0,0,0,0.10)]">
      <button
        type="button"
        onClick={() => set(zoom - 0.1)}
        aria-label={c.zoomOut} title={c.zoomOut}
        className="flex h-5 w-5 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-text"
      >
        <MinusIcon className="h-3 w-3" />
      </button>
      <span className="w-11 text-center font-mono text-[11px] text-text">{Math.round(zoom * 100)}%</span>
      <button
        type="button"
        onClick={() => set(zoom + 0.1)}
        aria-label={c.zoomIn} title={c.zoomIn}
        className="flex h-5 w-5 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-text"
      >
        <PlusIcon className="h-3 w-3" />
      </button>
      <span className="mx-0.5 h-4 w-px bg-border" />
      <button
        type="button"
        onClick={() => set(1)}
        aria-label={c.zoomFit} title={c.zoomFit}
        className="flex h-5 w-5 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-text"
      >
        <ArrowsPointingOutIcon className="h-3 w-3" />
      </button>
    </div>
  );
}

