// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";

const api = vi.hoisted(() => ({ runPreflight: vi.fn() }));
vi.mock("../lib/preflightApi", () => ({ runPreflight: api.runPreflight }));

const { usePreflightGate } = await import("./usePreflightGate");
const { useLabelStore } = await import("../store/labelStore");

const REPORT = { ok: true, errors: [], warnings: [] };

const run = async () => {
  const { result } = renderHook(() => usePreflightGate());
  return result.current();
};

beforeEach(() => {
  api.runPreflight.mockReset();
  useLabelStore.setState({
    variables: [{ id: "v1", name: "sn", fnNumber: 1, defaultValue: "A-001" }],
    dataset: null,
  });
});

describe("the pre-press gate", () => {
  it("serializes the live canvas and the default row into the request", async () => {
    api.runPreflight.mockResolvedValue({ kind: "ok", value: REPORT });
    expect(await run()).toEqual({ status: "ok", report: REPORT });
    const input = api.runPreflight.mock.calls[0]?.[0] as {
      designFile: { label: { widthMm: number }; pages: unknown[] };
      data: Record<string, string>;
    };
    expect(input.designFile.label.widthMm).toBeGreaterThan(0);
    expect(input.designFile.pages.length).toBeGreaterThan(0);
    expect(input.data.sn).toBe("A-001");
  });

  it("blocks when the server reports errors", async () => {
    const blocked = { ...REPORT, ok: false, errors: [{ rule: "offLabel", code: "x", level: "error", message: "m" }] };
    api.runPreflight.mockResolvedValue({ kind: "ok", value: blocked });
    expect(await run()).toEqual({ status: "blocked", report: blocked });
  });

  it("skips the check when there is no server", async () => {
    api.runPreflight.mockResolvedValue({ kind: "no_server" });
    expect(await run()).toEqual({ status: "skipped" });
  });

  it("skips when the server is out of reach", async () => {
    api.runPreflight.mockResolvedValue({ kind: "unreachable" });
    expect(await run()).toEqual({ status: "skipped" });
  });

  it("reports a server fault as failed instead of blocking", async () => {
    api.runPreflight.mockResolvedValue({ kind: "error", message: "HTTP 500" });
    expect(await run()).toEqual({ status: "failed" });
  });
});
