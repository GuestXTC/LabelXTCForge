import { describe, expect, it } from "vitest";
import { printLogToCsv, type PrintLogEntry } from "./printAudit";

const entry = (over: Partial<PrintLogEntry> = {}): PrintLogEntry => ({
  ts: 0,
  transport: "local",
  target: "QR588",
  bytes: 10,
  result: "sent",
  attempts: 1,
  durationMs: 5,
  ...over,
});

describe("printLogToCsv", () => {
  it("carries the device channel next to the transport", () => {
    const [head, row] = printLogToCsv([entry({ channel: "gdi" })]).split("\n");
    expect(head?.split(",")).toEqual(["时间", "传输", "通道", "目标", "字节数", "结果", "尝试次数", "耗时ms", "详情", "失败件路径"]);
    expect(row?.split(",")[1]).toBe("local");
    expect(row?.split(",")[2]).toBe("gdi");
  });

  it("leaves the channel empty on rows written before v0.11", () => {
    const row = printLogToCsv([entry()]).split("\n")[1];
    expect(row?.split(",")[2]).toBe("");
  });
});
