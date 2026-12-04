import { useEffect, useMemo, useState } from "react";
import {
  Bars3BottomLeftIcon,
  Bars3BottomRightIcon,
  Bars3Icon,
  Bars4Icon,
  BoldIcon,
} from "@heroicons/react/24/outline";
import { useLabelStore, useCurrentObjects, currentPageLabel } from "../../store/labelStore";
import { fontSelectGroups } from "../Properties/fontSelectGroups";
import { Select } from "../ui/Select";
import { useT } from "../../hooks/useT";
import { useSystemDirectoryFontGroup } from "../../hooks/useSystemDirectoryFontGroup";
import { dotsToUnit, unitToMm, unitLabel } from "@zplab/core/lib/units";
import { effectiveDpmm } from "@zplab/core/types/LabelConfig";
import {
  SYSTEM_FONT_PREFIX,
  loadSystemFont,
  parseSystemFontValue,
  systemFontValue,
  curatedSystemFonts,
  fontDisplayName,
} from "../../lib/systemFontPick";
import type { SystemFont } from "../../lib/systemFonts";
import { resolveTextMode } from "@zplab/core/registry/text";
import type { TextProps } from "@zplab/core/registry/text";
import type { LabelObject } from "@zplab/core/types/Group";
import { BLOCK_JUSTIFY_VALUES, type BlockJustify } from "@zplab/core/lib/zebraTextLayout";

/** 取第一个值，全部选出对象一致时才算「共同值」，否则给 undefined（控件显示为空）。 */
function common<T>(values: T[]): T | undefined {
  if (values.length === 0) return undefined;
  const [first] = values;
  return values.every((v) => v === first) ? first : undefined;
}

function textObjects(objects: LabelObject[], ids: readonly string[]): (LabelObject & { props: TextProps })[] {
  const wanted = new Set(ids);
  const found: (LabelObject & { props: TextProps })[] = [];
  const walk = (nodes: LabelObject[]) => {
    for (const n of nodes) {
      if (n.type === "group") {
        walk(n.children);
        continue;
      }
      if (n.type === "text" && wanted.has(n.id)) found.push(n as LabelObject & { props: TextProps });
    }
  };
  walk(objects);
  return found;
}

const JUSTIFY: { value: BlockJustify; icon: typeof Bars3Icon; title: string }[] = [
  { value: "L", icon: Bars3Icon, title: "左对齐" },
  { value: "C", icon: Bars3BottomRightIcon, title: "居中" },
  { value: "R", icon: Bars3BottomLeftIcon, title: "右对齐" },
  { value: "J", icon: Bars4Icon, title: "两端对齐" },
];

/**
 * 文字工具条：仿 DLabel / Office，紧贴在主工具条下面一行。
 * 只对「选中的文字对象」生效；没有选中文字时整条禁用（而不是去改默认样式，
 * 免得用户以为改的是某个对象）。多选时各控件显示共同值，混合态留空。
 */
export function TextToolbar() {
  const t = useT();
  const objects = useCurrentObjects();
  const label = useLabelStore(currentPageLabel);
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const updateObjects = useLabelStore((s) => s.updateObjects);

  const texts = useMemo(() => textObjects(objects, selectedIds), [objects, selectedIds]);

  const [sysFonts, setSysFonts] = useState<SystemFont[]>([]);
  useEffect(() => {
    void curatedSystemFonts().then(setSysFonts);
  }, []);

  const sysGroup = useMemo(
    () =>
      sysFonts.length > 0
        ? [
            {
              label: "常用字体",
              options: sysFonts.map((f) => ({ value: systemFontValue(f), label: fontDisplayName(f) })),
            },
          ]
        : [],
    [sysFonts],
  );

  const disabled = texts.length === 0;

  const fontValues = texts.map((o) => {
    const p = o.props;
    if (p.fontId) return p.fontId;
    const name = p.printerFontName;
    const hit = name ? sysFonts.find((f) => f.file_name.toLowerCase() === name.toLowerCase()) : undefined;
    if (hit) return systemFontValue(hit);
    return name ? `file:${name}` : "";
  });
  const fontValue = common(fontValues) ?? "";
  const fontGroups = useMemo(
    () => fontSelectGroups(label, t, t.registry.text.useLabelDefault, undefined, fontValue),
    [label, t, fontValue],
  );
  const fileGroup =
    fontValue.startsWith("file:")
      ? [{ options: [{ value: fontValue, label: fontValue.slice(5) }] }]
      : [];
  const systemDirGroup = useSystemDirectoryFontGroup();

  const heightValue = common(texts.map((o) => o.props.fontHeight));
  const boldValue = common(texts.map((o) => !!o.props.bold)) ?? false;
  const reverseValue = common(texts.map((o) => !!o.props.reverse)) ?? false;
  const rotationValue = common(texts.map((o) => o.props.rotation ?? "N"));
  const justifyValue = common(
    texts.map((o) => (resolveTextMode(o.props) === "normal" ? undefined : (o.props.blockJustify ?? "L"))),
  );
  // 对齐只对块文本（^FB / ^TB）有意义，普通 ^A 单行文本没有对齐概念。
  const justifyEnabled = texts.length > 0 && texts.every((o) => resolveTextMode(o.props) !== "normal");

  const unit = useLabelStore((s) => s.canvasSettings.unit);
  const dpmm = useLabelStore((s) => effectiveDpmm(currentPageLabel(s)));
  const heightText = heightValue === undefined ? "" : String(dotsToUnit(heightValue, dpmm, unit));

  const patchAll = (props: Partial<TextProps>) => {
    if (texts.length === 0) return;
    updateObjects(texts.map((o) => ({ id: o.id, changes: { props: { ...o.props, ...props } } })));
  };

  const applyFont = (v: string) => {
    if (v.startsWith(SYSTEM_FONT_PREFIX)) {
      const font = parseSystemFontValue(v, sysFonts);
      if (!font) return;
      void loadSystemFont(font)
        .catch(() => undefined)
        .then(() => patchAll({ fontId: undefined, printerFontName: font.file_name }));
      return;
    }
    if (v.startsWith("file:")) return;
    patchAll({ fontId: v || undefined, printerFontName: v ? undefined : undefined });
  };

  return (
    <div
      className="shrink-0 flex h-9 items-center gap-1 border-b border-border bg-surface px-2"
      role="toolbar"
      aria-label="文字格式"
    >
      <div className="w-[150px] shrink-0">
        <Select
          aria-label="字体"
          value={fontValue}
          groups={[{ options: [{ value: "", label: "默认字体" }] }, ...fontGroups, ...sysGroup, ...fileGroup, ...systemDirGroup]}
          disabled={disabled}
          onChange={applyFont}
        />
      </div>

      <div className="flex h-7 w-[92px] shrink-0 items-center gap-1 rounded border border-border bg-surface-2 px-1.5">
        <input
          type="number"
          aria-label="字高"
          title="字高（字体的高度，决定字号大小）"
          className="w-full min-w-0 bg-transparent font-mono text-xs text-text outline-none disabled:cursor-not-allowed"
          value={heightText}
          step={0.1}
          min={0}
          disabled={disabled}
          onChange={(e) => {
            const dots = Math.round(unitToMm(Number(e.target.value), unit) * dpmm);
            if (!Number.isFinite(dots)) return;
            patchAll({ fontHeight: Math.max(1, dots) });
          }}
        />
        <span className="shrink-0 font-mono text-[10px] text-muted">{unitLabel(unit)}</span>
      </div>

      <Sep />

      <Toggle active={boldValue} disabled={disabled} title="粗体（仅画布/位图输出，ZPL 无粗体指令）" onClick={() => patchAll({ bold: !boldValue })}>
        <BoldIcon className="h-4 w-4" />
      </Toggle>
      <Toggle active={reverseValue} disabled={disabled} title="反白（黑底白字）" onClick={() => patchAll({ reverse: !reverseValue })}>
        <span className="text-[12px] font-semibold">反</span>
      </Toggle>

      <Sep />

      {JUSTIFY.filter((j) => (BLOCK_JUSTIFY_VALUES as readonly string[]).includes(j.value)).map((j) => {
        const Icon = j.icon;
        return (
          <Toggle
            key={j.value}
            active={justifyValue === j.value}
            disabled={!justifyEnabled}
            title={justifyEnabled ? j.title : `${j.title}（仅块文本 ^FB/^TB 支持）`}
            onClick={() => patchAll({ blockJustify: j.value })}
          >
            <Icon className="h-4 w-4" />
          </Toggle>
        );
      })}

      <Sep />

      <div className="w-[86px] shrink-0">
        <Select
          aria-label="旋转"
          value={String(rotationValue ?? "")}
          disabled={disabled}
          groups={[{ options: [
            { value: "N", label: "0°" },
            { value: "R", label: "90°" },
            { value: "I", label: "180°" },
            { value: "B", label: "270°" },
          ] }]}
          onChange={(v) => patchAll({ rotation: v as TextProps["rotation"] })}
        />
      </div>

      <span className="ml-auto pr-1 text-[11px] text-muted">
        {disabled ? "选中文字后可调整" : `已选 ${texts.length} 个文字对象`}
      </span>
    </div>
  );
}

function Sep() {
  return <div className="mx-1 h-5 w-px shrink-0 bg-border" />;
}

function Toggle({
  active,
  disabled,
  title,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-7 w-7 items-center justify-center rounded border transition-colors ${
        active ? "border-accent bg-accent-dim text-accent" : "border-transparent text-text hover:bg-surface-2"
      } disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {children}
    </button>
  );
}
