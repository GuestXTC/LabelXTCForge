// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { classifyLabelFile, openLabelFileText } from "./openLabelFile";
import { useLabelStore } from "../store/labelStore";

beforeEach(() => {
  useLabelStore.getState().newDesign();
  useLabelStore.getState().clearUserError();
});

describe("classifyLabelFile", () => {
  it("按内容区分设计文件与原始 ZPL", () => {
    expect(classifyLabelFile('{"version":1}')).toBe("design");
    expect(classifyLabelFile("^XA^FDx^FS^XZ")).toBe("zpl");
    expect(classifyLabelFile("hello world")).toBe("unknown");
    expect(classifyLabelFile("   ")).toBe("unknown");
  });
});

describe("openLabelFileText", () => {
  it("无法识别的文件仍落到原来的错误提示", () => {
    expect(openLabelFileText("hello world")).toBe("unknown");
    expect(useLabelStore.getState().userError).not.toBeNull();
  });

  it("别人给的 .zpl 指令文本也按内容识别并导入", () => {
    const zpl = "^XA^FO10,10^A0N,30,30^FDHELLO^FS^XZ";
    useLabelStore.getState().clearUserError();
    expect(classifyLabelFile(zpl)).toBe("zpl");
    expect(openLabelFileText(zpl)).toBe("zpl");
    expect(useLabelStore.getState().userError).toBeNull();
    expect(useLabelStore.getState().pages.flatMap((p) => p.objects).length).toBeGreaterThan(0);
  });
});
