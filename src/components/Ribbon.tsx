import { useState } from "react";
import {
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  DocumentPlusIcon,
  FolderOpenIcon,
  ArrowDownTrayIcon,
  TableCellsIcon,
  PrinterIcon,
  EyeIcon,
} from "@heroicons/react/24/outline";
import { TableDialog } from "./Table/TableDialog";
import type { TableProps } from "@zplab/core/registry/table";
import { findObjectById, isGroup } from "@zplab/core/types/Group";
import { useLabelStore } from "../store/labelStore";

export interface RibbonActions {
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  /** 旧接口保留：导入/导出仍在“文件”菜单里，不在工具条上重复。 */
  onImport?: () => void;
  onExport?: () => void;
  /** 打印预览：打开输出面板（与打印同源，图标不同）。 */
  onPreview?: () => void;
  onPrint: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  documentMeta?: string;
  standaloneHeader?: boolean;
}

type Icon = typeof DocumentPlusIcon;

function BigButton({
  icon: IconComponent,
  label,
  onClick,
  disabled,
  accent,
}: {
  icon: Icon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  accent?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-[62px] flex-col items-center gap-1 rounded py-[6px] transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
        accent ? "text-accent hover:bg-accent-dim" : "text-text hover:bg-surface-2"
      }`}
    >
      <IconComponent className={`h-[22px] w-[22px] ${accent ? "text-accent" : "text-text"}`} />
      <span className="whitespace-nowrap text-[12px] leading-none">{label}</span>
    </button>
  );
}

function Sep() {
  return <span className="mx-1.5 h-[46px] w-px shrink-0 bg-border" />;
}

/** 快捷属性：选中单个对象时直接改 X / Y / 旋转（单位与画布一致，按 dpmm 换算成毫米显示）。 */
function QuickProps() {
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const page = useLabelStore((s) => s.pages[s.currentPageIndex]);
  const updateObject = useLabelStore((s) => s.updateObject);
  const dpmm = useLabelStore((s) => s.label.dpmm) || 8;

  const node = selectedIds.length === 1 && page ? findObjectById(page.objects, selectedIds[0] as string) : undefined;
  const leaf = node && !isGroup(node) ? node : undefined;

  const cell = (label: string, value: string | number, onChange?: (v: number) => void) => (
    <label className="flex items-center gap-1">
      <span className="text-[11px] text-muted">{label}</span>
      <input
        type="number"
        value={value}
        disabled={!onChange}
        onChange={(e) => onChange?.(Number(e.target.value))}
        className="h-[22px] w-[52px] rounded border border-border bg-surface px-1 text-[11px] text-text outline-none focus:border-accent disabled:opacity-50"
      />
    </label>
  );

  const mm = (dots: number) => Math.round((dots / dpmm) * 10) / 10;

  return (
    <div className="flex flex-col justify-center gap-1 px-2">
      <div className="flex items-center gap-2">
        {cell("X坐标", leaf ? mm(leaf.x) : "—", leaf ? (v) => updateObject(leaf.id, { x: Math.round(v * dpmm) }) : undefined)}
        {cell("Y坐标", leaf ? mm(leaf.y) : "—", leaf ? (v) => updateObject(leaf.id, { y: Math.round(v * dpmm) }) : undefined)}
        {cell("旋转", leaf ? leaf.rotation ?? 0 : "—", leaf ? (v) => updateObject(leaf.id, { rotation: v }) : undefined)}
      </div>
      <span className="text-[10px] leading-none text-muted">
        {leaf ? `已选中 1 个 · 类型 ${leaf.type}` : "未选中对象时不可编辑"}
      </span>
    </div>
  );
}

/** 顶部图标工具条（仿驰腾）：左侧大图标动作，中段撤销/表格，右侧快捷属性与打印。 */
export function Ribbon(actions: RibbonActions) {
  const [tableDialog, setTableDialog] = useState<{ targetId?: string; initial?: TableProps } | null>(null);
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const page = useLabelStore((s) => s.pages[s.currentPageIndex]);

  const selectedNode = selectedIds.length === 1 && page ? findObjectById(page.objects, selectedIds[0] as string) : undefined;
  const selectedTable = selectedNode && selectedNode.type === "table" ? (selectedNode.props as TableProps) : null;

  return (
    <div className="shrink-0 border-b border-border bg-surface">
      {actions.standaloneHeader && (
        <div className="flex h-7 items-center justify-between border-b border-border px-3">
          <div className="flex items-baseline gap-2">
            <span className="text-[13px] font-semibold text-text">LabelXTCForge</span>
            <span className="text-[11px] text-muted">标签设计</span>
          </div>
          {actions.documentMeta && <span className="font-mono text-[11px] text-muted">{actions.documentMeta}</span>}
        </div>
      )}

      <div className="flex h-[64px] items-center px-2">
        <BigButton icon={DocumentPlusIcon} label="新建" onClick={actions.onNew} />
        <BigButton icon={FolderOpenIcon} label="打开" onClick={actions.onOpen} />
        <BigButton icon={ArrowDownTrayIcon} label="保存" onClick={actions.onSave} />
        <Sep />
        <BigButton icon={ArrowUturnLeftIcon} label="撤销" onClick={actions.onUndo} disabled={!actions.canUndo} />
        <BigButton icon={ArrowUturnRightIcon} label="重做" onClick={actions.onRedo} disabled={!actions.canRedo} />
        <Sep />
        <BigButton
          icon={TableCellsIcon}
          label={selectedTable ? "编辑表格" : "表格"}
          onClick={() =>
            selectedTable && selectedNode
              ? setTableDialog({ targetId: selectedNode.id, initial: selectedTable })
              : setTableDialog({})
          }
        />
        <Sep />
        <QuickProps />
        <div className="ml-auto flex items-center gap-1">
          <BigButton icon={EyeIcon} label="打印预览" onClick={actions.onPreview ?? actions.onPrint} />
          <BigButton icon={PrinterIcon} label="打印" onClick={actions.onPrint} accent />
        </div>
      </div>

      {tableDialog && (
        <TableDialog
          initial={tableDialog.initial ?? undefined}
          targetId={tableDialog.targetId}
          onClose={() => setTableDialog(null)}
        />
      )}
    </div>
  );
}
