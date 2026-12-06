import { describe, it, expect } from "vitest";
import { importZplText } from "./zplImportService";
import { generateMultiPageZPL } from "./zplGenerator";

describe("geometry sidecar on later blocks", () => {
  it("is consumed on every block, so a multi-page export regenerates byte-stable", () => {
    const label = { widthMm: 70, heightMm: 40, dpmm: 8 };
    const leaf = (id: string) => ({ id, type: "text", x: 20, y: 35, rotation: 0, props: { content: id, fontHeight: 30, fontWidth: 0, rotation: "N" } }) as never;
    const src = generateMultiPageZPL(label, [{ objects: [leaf("a")] }, { objects: [leaf("b")] }]);
    const imported = importZplText(src, label.dpmm);
    expect(imported.pages.map((p) => p.objects.map((o) => o.comment))).toEqual([[undefined], [undefined]]);
    expect(generateMultiPageZPL(label, imported.pages.map((p) => ({ ...p, overlay: undefined })), imported.variables)).toBe(src);
  });
});

// The upstream groups for a field without ^FO/^FT and for a field that encodes the tag
// (^RF/^WT as written) test the 0.10 pass-through machinery this fork has not ported;
// they live in docs/upstream-0.10-assessment.md as remaining work, not here.

