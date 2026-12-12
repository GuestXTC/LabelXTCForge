import { useLabelStore } from "../../store/labelStore";
import { useChrome } from "../../hooks/useChrome";
import { formatTemplate } from "../../lib/formatTemplate";
import { PrintQueueButton } from "../PrintJobs/PrintQueueButton";

/** 底部状态栏（仿驰腾）：就绪 / 打印机 / 标签尺寸 / 选中数量。 */
export function StatusBar() {
  const c = useChrome();
  const label = useLabelStore((s) => s.label);
  const printTarget = useLabelStore((s) => s.printTarget);
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const userError = useLabelStore((s) => s.userError);

  const printer = printTarget.localPrinter || printTarget.serverPrinter || printTarget.host || c.statusNotChosen;
  const size = `${round(label.widthMm)} × ${round(label.heightMm)} mm`;

  return (
    <div className="flex h-7 shrink-0 items-center gap-0 border-t border-border bg-surface px-3 text-[12px] text-muted">
      <span className={userError ? "text-red-600" : "text-text"}>{userError ? c.statusError : c.statusReady}</span>
      <Divider />
      <span>
        {c.statusPrinter}: <span className="text-text">{printer}</span>
      </span>
      <Divider />
      <span>
        {c.statusLabelSize}: <span className="text-text">{size}</span>
      </span>
      <Divider />
      <span>{formatTemplate(c.statusSelectedFmt, { n: String(selectedIds.length) })}</span>
      <span className="ml-auto flex items-center gap-2">
        <PrintQueueButton />
        <span className="font-mono text-[11px]">{label.dpmm} dpmm</span>
      </span>
    </div>
  );
}

function Divider() {
  return <span className="mx-2 h-3 w-px bg-border" />;
}

const round = (v: number) => Math.round(v * 10) / 10;
