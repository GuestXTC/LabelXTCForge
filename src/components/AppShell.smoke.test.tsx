// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { AppShell } from "./AppShell";

afterEach(cleanup);

describe("AppShell 冒烟", () => {
  it("能渲染出菜单、工具条、组件库、状态栏", () => {
    const { container } = render(<AppShell />);
    expect(container.textContent).toContain("菜单");
    expect(container.textContent).toContain("新建");
    expect(container.textContent).toContain("组件库");
    expect(container.textContent).toContain("标签尺寸");
  });
});
