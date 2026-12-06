import { useState, type RefObject } from "react";
import { finishZplExport } from "../lib/exportZpl";
import {
  currentObjects,
  printDocumentOf,
  selectCanBatchExport,
  useLabelStore,
} from "../store/labelStore";
import { generateMultiPageZPL } from "@zplab/core/lib/zplGenerator";
import { sendZpl } from "../lib/sendZpl";
import { generateSetupScript, setupFormatBlocks } from "../lib/zplSetupScript";
import { printErrorMessage, printLabel, printReplaced } from "../lib/printSheet";
import { saveTextFile, saveErrorMessage, ZPL_SAVE_FILTERS } from "../lib/fileDialogs";
import { saveLabelImage } from "../lib/saveLabelImage";
import { currentPageLabel, selectLabelaryEndpoint } from "../store/labelStore.selectors";
import { buildActiveRow } from "@zplab/core/lib/variableBinding";
import { renderLabelImageUrl, renderLabelMono } from "../lib/labelImage";
import { tsplFromMono } from "../lib/tspl";
import { sendRawLocal } from "../lib/localPrint";
import { errorMessage } from "../lib/errorMessage";
import type { LabelCanvasHandle } from "../components/Canvas/LabelCanvas";

export function useZplImportExport(canvasRef: RefObject<LabelCanvasHandle | null>) {
  // Reactive: only what the UI rendering needs (menu enable +
  // label-count text). Event handlers below all read a fresh
  // snapshot via `useLabelStore.getState()` so generator inputs
  // come from the same point in time and the hook doesn't re-
  // render on every label / page / variable edit.
  const canBatchExport = useLabelStore(selectCanBatchExport);
  const batchRowCount = useLabelStore((s) => s.dataset?.rows.length ?? 0);
  // In the store, so PrinterSettingsModal can open the dialog on the setup script without prop-drilling.
  const outputSource = useLabelStore((s) => s.outputSource);
  const openOutputStore = useLabelStore((s) => s.openOutput);
  const closeOutput = useLabelStore((s) => s.closeOutput);

  const setUserError = useLabelStore((s) => s.setUserError);
  const clearUserError = useLabelStore((s) => s.clearUserError);
  const [showZplImport, setShowZplImport] = useState(false);

  const handleDownload = () => {
    const s = useLabelStore.getState();
    const { variables, pages } = printDocumentOf(s);
    const zpl = finishZplExport(generateMultiPageZPL(s.label, pages, variables));
    void saveTextFile(zpl, { filename: "label.zpl", filters: ZPL_SAVE_FILTERS })
      .then((wrote) => wrote && clearUserError())
      .catch(() => setUserError(saveErrorMessage));
  };

  const handleExportBatch = () => {
    const s = useLabelStore.getState();
    if (!selectCanBatchExport(s)) return;
    void saveTextFile(sendZpl(s), { filename: "label-batch.zpl", filters: ZPL_SAVE_FILTERS })
      .then((wrote) => wrote && clearUserError())
      .catch(() => setUserError(saveErrorMessage));
  };

  // The canvas capture the context menu saves, so both image exports hold the same pixels.
  const handleExportPng = () => {
    void saveLabelImage(canvasRef.current?.captureLabel() ?? Promise.resolve(null), "label.png");
  };

  // Prints the current page as the canvas draws it, with the active row substituted.
  // 打印一律抓画布：Labelary / 打印机回读都拿 ZPL 重新排版，内置字模没有汉字，中文会乱码或消失。
  const handlePrint = async () => {
    const renderer = "none" as const;
    // Two stages with two kinds of failure: the renderer may be out of reach, or no print may start.
    let image: string;
    const page = currentPageLabel(useLabelStore.getState());
    try {
      const s = useLabelStore.getState();
      const job = { label: page, objects: currentObjects(s), variables: printDocumentOf(s).variables, active: buildActiveRow(s.dataset, s.columnMapping, page) };
      image = await renderLabelImageUrl(renderer, job, {
        labelary: selectLabelaryEndpoint(s),
        printTarget: s.printTarget,
        captureCanvas: async (dots) => (await canvasRef.current?.captureLabelDots(dots)) ?? null,
      });
    } catch (e) {
      setUserError(errorMessage(e));
      return;
    }
    try {
      await printLabel(image, { widthMm: page.widthMm, heightMm: page.heightMm });
      clearUserError();
    } catch (e) {
      if (e !== printReplaced) setUserError(printErrorMessage);
    }
  };

  // TSPL 直发（二次开发）：QR-588 等 TSPL 标签机不认 ZPL。这里把当前页按 203dpi 画成
  // 1-bit 位图，用 SIZE/GAP/BITMAP/PRINT 直接发原始流，几何与中文都按所见打印。
  const handlePrintTspl = async (printerSystemName: string) => {
    const s = useLabelStore.getState();
    const label = { ...currentPageLabel(s), dpmm: 8 };
    const job = { label, objects: currentObjects(s), variables: printDocumentOf(s).variables, active: buildActiveRow(s.dataset, s.columnMapping, label) };
    const raster = await renderLabelMono("none", job, {
      labelary: selectLabelaryEndpoint(s),
      printTarget: s.printTarget,
      captureCanvas: async (dots) => (await canvasRef.current?.captureLabelDots(dots)) ?? null,
    });
    const script = tsplFromMono(raster, {
      widthMm: label.widthMm,
      heightMm: label.heightMm,
      copies: s.label.printQuantity ?? 1,
    });
    const result = await sendRawLocal(printerSystemName, script);
    if (result.kind === "error") throw new Error(result.message);
  };

  // The setup script captures `now` at the click, so a live clock stays right.
  const currentZpl = () => {
    const s = useLabelStore.getState();
    if (outputSource === 'setupScript') {
      return generateSetupScript(s.printerProfile, setupFormatBlocks(s.label, s.pages, s.variables));
    }
    return sendZpl(s);
  };

  return {
    showZplImport,
    openZplImport: () => setShowZplImport(true),
    closeZplImport: () => setShowZplImport(false),
    outputSource,
    openOutput: () => openOutputStore('label'),
    closeOutput,
    currentZpl,
    handleDownload,
    handleExportBatch,
    canBatchExport,
    batchRowCount,
    handlePrint,
    handlePrintTspl,
    handleExportPng,
  };
}