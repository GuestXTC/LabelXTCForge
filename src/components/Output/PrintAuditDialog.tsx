import { useCallback, useEffect, useId, useState } from "react";
import { XMarkIcon } from "@heroicons/react/16/solid";
import { DialogShell } from "../ui/DialogShell";
import { buttonCls } from "../ui/formStyles";
import {
  clearPrintLog,
  exportPrintLog,
  readFailedPayload,
  readPrintLog,
  type PrintLogEntry,
} from "../../lib/printAudit";
import { sendViaNetwork } from "../../lib/zebraPrint";

const RESULT_TEXT: Record<string, string> = {
  sent: "成功",
  refused: "端口拒绝",
  unreachable: "不可达",
  error: "发送失败",
};

const RESULT_TONE: Record<string, string> = {
  sent: "text-green-400",
  refused: "text-red-400",
  unreachable: "text-red-400",
  error: "text-red-400",
};

function stamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** `host:port` -> host and port; null when the row came from a local queue. */
function splitTarget(target: string): { host: string; port: number } | null {
  const at = target.lastIndexOf(":");
  if (at <= 0) return null;
  const port = Number(target.slice(at + 1));
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return null;
  return { host: target.slice(0, at), port };
}

interface RowState {
  /* reserved for per-row progress when a reprint runs */
  busy?: boolean;
  message?: string;
}

/** 打印审计：每次发送的通道、目标、结果与耗时，失败件可原样重发。 */
export function PrintAuditDialog({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const [entries, setEntries] = useState<PrintLogEntry[]>([]);
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<Record<string, RowState>>({});

  const refresh = useCallback(async () => {
    setEntries(await readPrintLog());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleExport() {
    try {
      const saved = await exportPrintLog(entries);
      setNote(saved ? "已导出" : "");
    } catch {
      setNote("导出失败");
    }
  }

  async function handleClear() {
    if (!window.confirm("清空打印日志和所有留存的失败件？此操作不可撤销。")) return;
    await clearPrintLog();
    setNote("已清空");
    await refresh();
  }

  async function handleResend(entry: PrintLogEntry) {
    const payloadPath = entry.payloadPath;
    if (!payloadPath) return;
    const target = splitTarget(entry.target);
    if (!target) {
      setRows((r) => ({ ...r, [payloadPath]: { message: "仅支持网络通道重发" } }));
      return;
    }
    setRows((r) => ({ ...r, [payloadPath]: { busy: true } }));
    try {
      const zpl = await readFailedPayload(payloadPath);
      const result = await sendViaNetwork(target.host, target.port, zpl);
      const ok = result.kind === "sent" || result.kind === "no_response";
      setRows((r) => ({
        ...r,
        [payloadPath]: { message: ok ? "已重发" : `重发失败：${result.kind}` },
      }));
      if (ok) await refresh();
    } catch (e) {
      setRows((r) => ({
        ...r,
        [payloadPath]: { message: `重发失败：${e instanceof Error ? e.message : String(e)}` },
      }));
    }
  }

  const failed = entries.filter((e) => e.result !== "sent").length;

  return (
    <DialogShell
      onClose={onClose}
      labelledBy={titleId}
      portal
      boxClassName="bg-surface border border-border rounded-lg w-[46rem] max-w-[95vw] max-h-[85vh] flex flex-col shadow-2xl"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-3 border-b border-border">
        <h2 id={titleId} className="text-sm font-medium text-text">
          打印日志
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="p-0.5 rounded text-muted hover:text-text hover:bg-surface-2 transition-colors"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-2 border-b border-border">
        <span className="font-mono text-[10px] text-muted">
          共 {entries.length} 条，失败 {failed} 条
          {note && <span className="ml-2 text-green-400">{note}</span>}
        </span>
        <div className="flex items-center gap-2">
          <button type="button" className={buttonCls} onClick={() => void refresh()}>
            刷新
          </button>
          <button type="button" className={buttonCls} onClick={() => void handleExport()} disabled={entries.length === 0}>
            导出 CSV
          </button>
          <button type="button" className={buttonCls} onClick={() => void handleClear()} disabled={entries.length === 0}>
            清空
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-col gap-1 overflow-auto px-4 py-3">
        {entries.length === 0 ? (
          <p className="font-mono text-[10px] text-muted">暂无记录。每次发送（含批量）都会在这里留一行。</p>
        ) : (
          [...entries].reverse().map((e, i) => {
            const key = e.payloadPath ?? `${e.ts}-${i}`;
            const row = rows[key];
            return (
              <div
                key={key}
                className="grid grid-cols-[6.5rem_8.5rem_4.5rem_1fr_auto] items-center gap-2 rounded border border-border px-2 py-1 font-mono text-[10px]"
              >
                <span className="text-muted">{stamp(e.ts)}</span>
                <span className="truncate text-text" title={e.target}>
                  {e.target}
                </span>
                <span className={RESULT_TONE[e.result] ?? "text-text"}>{RESULT_TEXT[e.result] ?? e.result}</span>
                <span className="truncate text-muted" title={e.detail}>
                  {e.bytes} B · {e.attempts} 次 · {e.durationMs} ms
                  {e.detail ? ` · ${e.detail}` : ""}
                  {row?.message && <span className="ml-2 text-green-400">{row.message}</span>}
                </span>
                {e.payloadPath && e.result !== "sent" ? (
                  <button
                    type="button"
                    className={buttonCls}
                    disabled={row?.busy}
                    onClick={() => void handleResend(e)}
                  >
                    {row?.busy ? "重发中" : "重发"}
                  </button>
                ) : (
                  <span />
                )}
              </div>
            );
          })
        )}
      </div>
    </DialogShell>
  );
}
