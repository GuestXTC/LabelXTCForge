import { useId } from "react";
import { useLabelStore } from "../../store/labelStore";
import { preflightStringsFor } from "../../locales/preflightStrings";
import type { PreflightIssue, PreflightReport } from "../../lib/preflightApi";
import { DialogShell } from "../ui/DialogShell";
import { primaryButtonCls, sectionHeadingCls } from "../ui/formStyles";

interface Props {
  report: PreflightReport;
  onClose: () => void;
  /** Select the offending object and bring its page into view. */
  onJump: (objectId: string, pageIndex?: number) => void;
}

const RULE_TAG: Record<string, string> = {
  emptyField: "字段",
  oversize: "尺寸",
  offLabel: "越界",
  barcodeUnscannable: "条码",
  dpiMismatch: "分辨率",
  missingCapability: "能力",
  other: "其它",
};

function IssueRow({
  issue,
  tone,
  jumpLabel,
  onJump,
}: {
  issue: PreflightIssue;
  tone: string;
  jumpLabel: string;
  onJump: Props["onJump"];
}) {
  return (
    <li className="flex items-start gap-2 px-3 py-1.5 border-b border-border last:border-b-0">
      <span className={`mt-0.5 shrink-0 rounded px-1 text-[10px] leading-4 ${tone}`}>
        {RULE_TAG[issue.rule] ?? issue.rule}
      </span>
      <span className="flex-1 text-[12px] text-text">
        {issue.message}
        {issue.detail && <span className="ml-1 text-muted">（{issue.detail}）</span>}
      </span>
      {issue.objectId !== undefined && (
        <button
          onClick={() => onJump(issue.objectId as string, issue.pageIndex)}
          className="shrink-0 text-[11px] text-accent hover:underline"
        >
          {jumpLabel}
        </button>
      )}
    </li>
  );
}

/** The pre-press findings: errors block the press, warnings only report. Every
 *  row with an object can be clicked to select it on the canvas. */
export function PreflightDialog({ report, onClose, onJump }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const t = preflightStringsFor(locale);
  const titleId = useId();
  const blocked = report.errors.length > 0;
  return (
    <DialogShell
      portal
      onClose={onClose}
      labelledBy={titleId}
      boxClassName="bg-surface border border-border rounded shadow-lg flex flex-col w-[640px] max-w-[94vw] max-h-[80vh]"
    >
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border shrink-0">
        <span id={titleId} className={sectionHeadingCls}>
          {t.title}
        </span>
        <span className="text-[11px] text-muted">{t.subtitle}</span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {report.errors.length === 0 && report.warnings.length === 0 && (
          <p className="px-3 py-3 text-[12px] text-muted">{t.empty}</p>
        )}
        {report.errors.length > 0 && (
          <section>
            <p className="px-3 pt-2 pb-1 text-[11px] font-medium text-red-600 dark:text-red-400">{t.errors}</p>
            <ul>
              {report.errors.map((issue, i) => (
                <IssueRow
                  key={`e-${issue.code}-${issue.objectId ?? i}`}
                  issue={issue}
                  tone="bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                  jumpLabel={t.jump}
                  onJump={onJump}
                />
              ))}
            </ul>
          </section>
        )}
        {report.warnings.length > 0 && (
          <section>
            <p className="px-3 pt-2 pb-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">{t.warnings}</p>
            <ul>
              {report.warnings.map((issue, i) => (
                <IssueRow
                  key={`w-${issue.code}-${issue.objectId ?? i}`}
                  issue={issue}
                  tone="bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                  jumpLabel={t.jump}
                  onJump={onJump}
                />
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-border shrink-0">
        <span className="text-[11px] text-muted">{blocked ? t.blockedHint : t.warnHint}</span>
        <button onClick={onClose} className={primaryButtonCls}>
          {t.close}
        </button>
      </div>
    </DialogShell>
  );
}
