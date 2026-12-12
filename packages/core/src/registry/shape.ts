import type { PropSpecs } from '../types/propSpec';
import type { ObjectTypeCore } from '../types/ObjectType';
import { graphicBoxAnchor, sizedAnchorBox, wrapReverse, ZPL_COLORS, type ZplColor } from './zplHelpers';
import { commitWidthHeightTransform } from './transformHelpers';
import { SHAPE_KINDS, type ShapeKind } from '../lib/shapeOutline';
import { shapeGfaCached } from '../lib/shapeRaster';

export type { ShapeKind } from '../lib/shapeOutline';
export { SHAPE_KINDS } from '../lib/shapeOutline';

export interface ShapeProps {
  /** Which outline to draw; see SHAPE_KINDS for the catalogue. */
  kind: ShapeKind;
  width: number;
  height: number;
  /** Outline weight in dots, extruded inward like ^GB. */
  thickness: number;
  /** Solid fill instead of an outline. */
  filled: boolean;
  color: ZplColor;
  /** Field-level inversion (^LRY wrap), same as box/ellipse. */
  reverse?: boolean;
  /** Last ^GF generated for these props. Written by `toZPL` and persisted so
   *  a headless host (no canvas) can still ship the graphic the editor saw. */
  _gfaCache?: string;
}

export const SHAPE_PROP_SPECS: PropSpecs<ShapeProps> = {
  kind: { type: 'string', values: [...SHAPE_KINDS] },
  width: { type: 'number', scale: 'dots' },
  height: { type: 'number', scale: 'dots' },
  thickness: { type: 'number', scale: 'dots' },
  filled: { type: 'boolean' },
  color: { type: 'string', values: ZPL_COLORS },
  reverse: { type: 'boolean' },
  _gfaCache: { type: 'string' },
};

/** Props that change the bits; editing one drops the cached payload. */
const RASTER_KEYS = ['kind', 'width', 'height', 'thickness', 'filled'] as const;

export const shape: ObjectTypeCore<ShapeProps> = {
  label: 'Shape',
  icon: '★',
  // The bytes that print are ^GF; a fallback box is ^GB. The palette badge
  // shows the command that actually ships for the common case.
  zplCmd: '^GF',
  group: 'shape',
  propSpecs: SHAPE_PROP_SPECS,
  defaultProps: {
    kind: 'rect',
    width: 200,
    height: 120,
    thickness: 3,
    filled: false,
    color: 'B',
  },
  defaultSize: { width: 200, height: 120 },

  commitTransform: commitWidthHeightTransform,

  anchorBox: sizedAnchorBox,

  normalizeChanges: (obj, changes) => {
    // A geometry edit invalidates the pre-rendered payload; keeping it would
    // print the old silhouette at the new size.
    const props = (changes as { props?: Record<string, unknown> }).props;
    if (!props || !RASTER_KEYS.some((k) => k in props)) return changes;
    if (!obj.props._gfaCache) return changes;
    return {
      ...changes,
      props: { ...props, _gfaCache: undefined },
    } as typeof changes;
  },

  toZPL: (obj) => {
    const p = obj.props;
    const anchor = graphicBoxAnchor(obj, sizedAnchorBox(obj));
    const gfa = p._gfaCache ?? shapeGfaCached(p);
    if (!gfa) {
      // Headless host with no cached payload: a real box beats a silent
      // no-op, and the preflight surface flags the substitution.
      const t = p.filled ? Math.min(p.width, p.height) : Math.max(1, p.thickness);
      return wrapReverse(p.reverse, `${anchor}^GB${p.width},${p.height},${t},${p.color},0^FS`);
    }
    // ^FR inverts the field so a white shape knocks its silhouette out of a
    // dark background, the same trick box/ellipse use via color.
    const invert = p.color === 'W' ? '^FR' : '';
    return wrapReverse(p.reverse, `${anchor}${invert}${gfa}^FS`);
  },
};
