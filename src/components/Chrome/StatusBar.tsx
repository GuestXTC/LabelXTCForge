import { useLabelStore } from "../../store/labelStore";

/** 底部状态栏（仿驰腾）：就绪 / 打印机 / 标签尺寸 / 选中数量。 */
export function StatusBar() {
  const label = useLabelStore((s) => s.label);
  const printTarget = useLabelStore((s) => s.printTarget);
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const userError = useLabelStore((s) => s.userError);

  const printer = printTarget.localPrinter || printTarget.serverPrinter || printTarget.host || "未选择";
  const size = `${round(label.widthMm)} × ${round(label.heightMm)} mm`;

  return (
    <div className="flex h-7 shrink-0 items-center gap-0 border-t border-border bg-surface px-3 text-[12px] text-muted">
      <span className={userError ? "text-red-600" : "text-text"}>{userError ? "出错" : "就绪"}</span>
      <Divider />
      <span>
        打印机: <span className="text-text">{printer}</span>
      </span>
      <Divider />
      <span>
        标签尺寸: <span className="text-text">{size}</span>
      </span>
      <Divider />
      <span>
        选中 <span className="text-text">{selectedIds.length}</span> 个
      </span>
      <span className="ml-auto font-mono text-[11px]">{label.dpmm} dpmm</span>
    </div>
  );
}

function Divider() {
  return <span className="mx-2 h-3 w-px bg-border" />;
}

const round = (v: number) => Math.round(v * 10) / 10;
