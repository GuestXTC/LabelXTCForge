# Pending tests from upstream v0.10.0

`repeatCopies.test.ts` — 80 upstream cases. 49 pass against the ported core
(`lib/repeatCopies.ts`, `printerAnchor.measuredBoundsDots`, `objectBounds.boxIntersection`,
`registry.propsOnRow`, `preflight.repeatCopyPlacementFindings`, `designFile` repeat/design-id schema).
The remaining 31 wait on the generator side: `zplGenerator` multi-page copy emission,
`ES:`/byte-replay shaping per copy, and counter values through `generateZPL`.

Move the file back under `packages/core/src/lib/` once that port lands.
