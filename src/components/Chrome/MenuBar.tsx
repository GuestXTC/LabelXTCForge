import { Bars3Icon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { Menu, MenuButton, MenuItems } from "@headlessui/react";
import { DropdownItem, DropdownSeparator, menuPanelCls } from "../ui/DropdownMenu";

/** 顶部「菜单」下拉：把原先横排的文件·视图·标签·打印·数据·帮助收进一个按钮，
 *  挂在功能条最左（新建之前）。具体动作仍复用 AppShell 里已有的 handler，
 *  避免两套逻辑分叉。编辑（撤销/重做）不再放这里——功能条上已有独立按钮。 */
export interface MenuBarProps {
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onImportZpl: () => void;
  onExportZpl: () => void;
  onImportCsv: () => void;
  onConnectData: () => void;
  onOutput: () => void;
  onPrinterSettings: () => void;
  onOutputSettings: () => void;
  onAddPage: () => void;
  onLabelSettings: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleTheme: () => void;
  onGithub: () => void;
}

/** 分组小标题：不可点，只做视觉分区。 */
function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-3 pt-1.5 pb-0.5 font-mono text-[10px] uppercase tracking-wide text-muted">
      {children}
    </div>
  );
}

export function MenuBar(p: MenuBarProps) {
  return (
    <Menu>
      <MenuButton className="flex h-[52px] w-14 flex-col items-center justify-center gap-1 rounded text-text transition-colors hover:bg-surface-2 data-[open]:bg-accent-dim data-[open]:text-accent">
        {({ open }) => (
          <>
            <span className="flex items-center gap-0.5">
              <Bars3Icon className="h-[20px] w-[20px]" />
              <ChevronDownIcon className={`h-2.5 w-2.5 transition-transform ${open ? "rotate-180" : ""}`} />
            </span>
            <span className="text-[11px] leading-none">菜单</span>
          </>
        )}
      </MenuButton>
      <MenuItems anchor="bottom start" modal={false} className={`${menuPanelCls} w-52 p-1`}>
        <GroupLabel>文件</GroupLabel>
        <DropdownItem onClick={p.onNew}>新建</DropdownItem>
        <DropdownItem onClick={p.onOpen}>打开设计</DropdownItem>
        <DropdownItem onClick={p.onSave}>保存设计</DropdownItem>
        <DropdownItem onClick={p.onImportZpl}>导入 ZPL</DropdownItem>
        <DropdownItem onClick={p.onExportZpl}>导出 ZPL</DropdownItem>
        <DropdownSeparator />
        <GroupLabel>视图</GroupLabel>
        <DropdownItem onClick={p.onToggleGrid}>{p.showGrid ? "隐藏网格" : "显示网格"}</DropdownItem>
        <DropdownItem onClick={p.onToggleSnap}>{p.snapEnabled ? "关闭对象吸附" : "开启对象吸附"}</DropdownItem>
        <DropdownItem onClick={p.onToggleLeft}>左侧工具栏</DropdownItem>
        <DropdownItem onClick={p.onToggleRight}>右侧属性面板</DropdownItem>
        <DropdownItem onClick={p.onToggleTheme}>切换明暗主题</DropdownItem>
        <DropdownSeparator />
        <GroupLabel>标签</GroupLabel>
        <DropdownItem onClick={p.onLabelSettings}>标签参数</DropdownItem>
        <DropdownItem onClick={p.onAddPage}>新建页</DropdownItem>
        <DropdownSeparator />
        <GroupLabel>打印</GroupLabel>
        <DropdownItem onClick={p.onOutput}>打印预览</DropdownItem>
        <DropdownItem onClick={p.onPrinterSettings}>打印机设置</DropdownItem>
        <DropdownItem onClick={p.onOutputSettings}>输出设置</DropdownItem>
        <DropdownSeparator />
        <GroupLabel>数据</GroupLabel>
        <DropdownItem onClick={p.onImportCsv}>导入 CSV</DropdownItem>
        <DropdownItem onClick={p.onConnectData}>连接数据库</DropdownItem>
        <DropdownSeparator />
        <DropdownItem onClick={p.onGithub}>项目主页</DropdownItem>
      </MenuItems>
    </Menu>
  );
}
