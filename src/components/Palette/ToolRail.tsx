import { useState } from "react";
import {
  CursorArrowRaysIcon,
  Bars3BottomLeftIcon,
  PhotoIcon,
  QrCodeIcon,
  RectangleGroupIcon,
  MinusIcon,
} from "@heroicons/react/24/outline";
import { useLabelStore } from "../../store/labelStore";

/** 左侧图标导轨（仿驰腾）：一列「图标 + 中文名」，点一下就在画布上落一个对象。 */
interface RailItem {
  key: string;
  label: string;
  icon?: typeof PhotoIcon;
  glyph?: string;
  add?: string;
}

const ITEMS: RailItem[] = [
  { key: "select", label: "选择工具", icon: CursorArrowRaysIcon },
  { key: "text", label: "文本", icon: Bars3BottomLeftIcon, add: "text" },
  { key: "barcode", label: "条码", glyph: "||||", add: "code128" },
  { key: "qrcode", label: "二维码", icon: QrCodeIcon, add: "qrcode" },
  { key: "line", label: "线条", icon: MinusIcon, add: "line" },
  { key: "box", label: "矩形", icon: RectangleGroupIcon, add: "box" },
  { key: "image", label: "图片", icon: PhotoIcon, add: "image" },
];

function BarcodeGlyph({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={`h-[20px] w-[20px] ${active ? "text-accent" : "text-text"}`} aria-hidden="true">
      {[2, 4, 7, 9, 12, 14, 17].map((x, i) => (
        <rect key={x} x={x} y={2} width={i % 2 === 0 ? 1.4 : 1} height={16} fill="currentColor" />
      ))}
    </svg>
  );
}

interface Props {
  onOpenLibrary?: () => void;
}

export function ToolRail({ onOpenLibrary }: Props) {
  const addObject = useLabelStore((s) => s.addObject);
  const selectObject = useLabelStore((s) => s.selectObject);
  const label = useLabelStore((s) => s.label);
  const [active, setActive] = useState("select");

  const place = (type: string) => {
    const dpmm = label.dpmm || 8;
    const x = Math.round((label.widthMm * dpmm) / 4);
    const y = Math.round((label.heightMm * dpmm) / 4);
    addObject(type, { x, y });
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto py-1">
      {ITEMS.map((item) => {
        const isActive = active === item.key;
        const Icon = item.icon;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              setActive(item.key);
              if (item.add) place(item.add);
              else selectObject(null);
            }}
            className={`group relative mx-1 my-[1px] flex flex-col items-center gap-1 rounded py-2 transition-colors ${
              isActive ? "bg-accent-dim text-accent" : "text-text hover:bg-surface-2"
            }`}
          >
            {item.key === "barcode" ? (
              <BarcodeGlyph active={isActive} />
            ) : Icon ? (
              <Icon className={`h-[20px] w-[20px] ${isActive ? "text-accent" : "text-text"}`} />
            ) : (
              <span className="font-mono text-[15px] leading-none">{item.glyph}</span>
            )}
            <span className={`text-[11px] leading-none ${isActive ? "text-accent" : "text-text"}`}>
              {item.label}
            </span>
            {isActive && <span className="absolute left-0 top-1/2 h-8 w-[2px] -translate-y-1/2 bg-accent rounded-r" />}
          </button>
        );
      })}

      {onOpenLibrary && (
        <>
          <div className="mx-2 my-1 border-t border-border" />
          <button
            type="button"
            onClick={onOpenLibrary}
            className="mx-1 flex flex-col items-center gap-1 rounded py-2 text-text transition-colors hover:bg-surface-2"
          >
            <span className="font-mono text-[15px] leading-none">☰</span>
            <span className="text-[11px] leading-none">组件库</span>
          </button>
        </>
      )}
    </div>
  );
}
