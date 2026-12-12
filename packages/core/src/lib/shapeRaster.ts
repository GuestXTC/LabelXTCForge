/**
 * Rasterises a `shape` outline to the 1-bit ^GFA payload the printer eats.
 *
 * Shapes are vector-only in the model; the firmware has no polygon command, so
 * the canvas is the one honest bridge: paint the same outline the editor draws
 * at dot resolution, threshold it, and ship the bits. Browser-only by nature —
 * headless hosts fall back to whatever ^GFA the file already carries.
 */
import { gfaFromRaster, packMonoBits } from './imageToZpl';
import { applyShapeRotation, paintShape, type ShapeKind, type ShapePaintCtx } from './shapeOutline';
import { isAxisSwapped, type ZplRotation } from '../registry/rotation';

export interface ShapeRasterRequest {
  kind: ShapeKind;
  /** Upright footprint. A quarter turn swaps the emitted axes, not these. */
  width: number;
  height: number;
  thickness: number;
  filled: boolean;
  rotation?: ZplRotation;
}

/** Decode threshold for the painted outline: anything darker than this prints
 *  a dot. The palette is pure black on white, so the exact value only guards
 *  anti-aliased edges from haloing. */
const THRESHOLD = 128;

/** Footprint of the emitted bitmap: upright except on a quarter turn, which
 *  swaps the axes. Mirrors shapeAnchorBox / objectBounds. */
export function shapeEmitDims(
  width: number,
  height: number,
  rotation: ZplRotation = 'N',
): { width: number; height: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  return isAxisSwapped(rotation) ? { width: h, height: w } : { width: w, height: h };
}

/** ^GFA for one shape, or undefined when no 2D context exists (headless). */
export function shapeGfa(req: ShapeRasterRequest): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const rotation = req.rotation ?? 'N';
  const uprightW = Math.max(1, Math.round(req.width));
  const uprightH = Math.max(1, Math.round(req.height));
  // The printer has no rotate-graphic command, so the quarter turn is baked
  // into the bits: the canvas is allocated at the rotated footprint and the
  // upright outline is drawn through a transform.
  const { width, height } = shapeEmitDims(req.width, req.height, rotation);
  const bytesPerRow = Math.ceil(width / 8);
  const paddedWidth = bytesPerRow * 8;

  const canvas = document.createElement('canvas');
  canvas.width = paddedWidth;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  // A stub 2D context (some headless DOM shims hand one out without the
  // drawing methods) would throw halfway through the paint; treat it like no
  // canvas at all so the caller can fall back instead of crashing an emit.
  if (!ctx || typeof ctx.save !== 'function') return undefined;

  try {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, paddedWidth, height);
    ctx.save();
    applyShapeRotation(ctx, rotation, width, height);
    paintShape(
      ctx as unknown as ShapePaintCtx,
      req.kind,
      uprightW,
      uprightH,
      req.thickness,
      req.filled,
    );
    ctx.restore();

    const pixels = ctx.getImageData(0, 0, paddedWidth, height).data;
    return gfaFromRaster({
      bytes: packMonoBits(pixels, paddedWidth, height, THRESHOLD),
      bytesPerRow,
      paddedWidth,
      widthDots: width,
      heightDots: height,
    });
  } catch {
    return undefined;
  }
}

/** Memoised {@link shapeGfa}: toZPL runs on every keystroke, and a redraw of a
 *  100×120 shape is cheap but not free. Keyed on every prop that changes the
 *  bits; capped so a long editing session cannot grow without bound. */
const CACHE_LIMIT = 96;
const cache = new Map<string, string>();

export function shapeGfaCached(req: ShapeRasterRequest): string | undefined {
  const key = `${req.kind}|${Math.round(req.width)}x${Math.round(req.height)}|${Math.round(req.thickness)}|${req.filled ? 1 : 0}|${req.rotation ?? 'N'}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const gfa = shapeGfa(req);
  if (gfa === undefined) return undefined;
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, gfa);
  return gfa;
}
