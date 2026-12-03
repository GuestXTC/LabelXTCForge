// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { AppShell } from "./AppShell";

afterEach(cleanup);

describe("AppShell 冒烟", () => {
  it("能渲染出菜单栏、工具条、导轨、状态栏", () => {
    const { container } = render(<AppShell />);
    expect(container.textContent).toContain("文件");
    expect(container.textContent).toContain("选择工具");
    expect(container.textContent).toContain("标签尺寸");
  });
});
