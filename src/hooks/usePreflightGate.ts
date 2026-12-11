import { useCallback } from "react";
import { serializeDesign } from "@zplab/core/lib/designFile";
import { useLabelStore } from "../store/labelStore";
import { runPreflight, type PreflightReport } from "../lib/preflightApi";

/** Why the gate let the press go or stopped it. `skipped` is a build with no
 *  server (the desktop shell), which must not brick printing. */
export type PreflightOutcome =
  | { status: "ok"; report: PreflightReport }
  | { status: "blocked"; report: PreflightReport }
  | { status: "skipped" }
  | { status: "failed" };

/** The row about to print: the mapped dataset row when one is loaded, else
 *  each variable's stored default. */
function rowValues(state: ReturnType<typeof useLabelStore.getState>): Record<string, string> {
  const dataset = state.dataset;
  const row = dataset?.rows[dataset.activeRowIndex];
  const out: Record<string, string> = {};
  for (const variable of state.variables) {
    const column = dataset && row ? dataset.headers.indexOf(variable.name) : -1;
    out[variable.name] = column >= 0 ? (row?.[column] ?? "") : (variable.defaultValue ?? "");
  }
  return out;
}

/** Runs the server's pre-press check against the canvas as it stands now.
 *  Read at call time (not from render state) so the click checks exactly the
 *  bytes the press would send. */
export function usePreflightGate(): () => Promise<PreflightOutcome> {
  return useCallback(async () => {
    const state = useLabelStore.getState();
    const designFile = JSON.parse(
      serializeDesign(state.label, state.pages, state.variables, state.columnMapping, state.dataSourceRef),
    ) as unknown;
    const result = await runPreflight({ designFile, data: rowValues(state) });
    if (result.kind === "ok") {
      return result.value.ok
        ? { status: "ok", report: result.value }
        : { status: "blocked", report: result.value };
    }
    if (result.kind === "no_server" || result.kind === "unreachable") return { status: "skipped" };
    return { status: "failed" };
  }, []);
}
