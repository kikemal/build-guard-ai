import * as ort from "onnxruntime-node";
import sharp from "sharp";

import { classNameForId } from "@/vision/model/classes.js";

export interface Detection {
  classId: number;
  className: string;
  confidence: number;
  bbox: { x: number; y: number; width: number; height: number };
}

const INPUT_SIZE = 640;

export interface LetterboxMeta {
  scale: number;
  padX: number;
  padY: number;
  origWidth: number;
  origHeight: number;
}

/**
 * Loads a YOLO ONNX model session.
 * @param modelPath - Path to .onnx file
 * @returns Inference session
 */
export async function loadModel(modelPath: string): Promise<ort.InferenceSession> {
  return ort.InferenceSession.create(modelPath, {
    executionProviders: ["cpu"],
  });
}

/**
 * Letterboxes an image to 640x640 and returns CHW float32 tensor data + meta.
 * @param imageBuffer - JPEG/PNG bytes
 * @returns Tensor data and letterbox metadata
 */
export async function preprocessImage(imageBuffer: Buffer): Promise<{
  tensorData: Float32Array;
  meta: LetterboxMeta;
}> {
  const image = sharp(imageBuffer);
  const metadata = await image.metadata();
  const origWidth = metadata.width ?? INPUT_SIZE;
  const origHeight = metadata.height ?? INPUT_SIZE;
  const scale = Math.min(INPUT_SIZE / origWidth, INPUT_SIZE / origHeight);
  const resizedW = Math.round(origWidth * scale);
  const resizedH = Math.round(origHeight * scale);
  const padX = Math.floor((INPUT_SIZE - resizedW) / 2);
  const padY = Math.floor((INPUT_SIZE - resizedH) / 2);

  const { data } = await image
    .resize(resizedW, resizedH, { fit: "fill" })
    .extend({
      top: padY,
      bottom: INPUT_SIZE - resizedH - padY,
      left: padX,
      right: INPUT_SIZE - resizedW - padX,
      background: { r: 114, g: 114, b: 114, alpha: 1 },
    })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const floatData = new Float32Array(1 * 3 * INPUT_SIZE * INPUT_SIZE);
  const hw = INPUT_SIZE * INPUT_SIZE;
  for (let i = 0; i < hw; i++) {
    floatData[i] = (data[i * 3] ?? 0) / 255;
    floatData[hw + i] = (data[i * 3 + 1] ?? 0) / 255;
    floatData[2 * hw + i] = (data[i * 3 + 2] ?? 0) / 255;
  }

  return {
    tensorData: floatData,
    meta: { scale, padX, padY, origWidth, origHeight },
  };
}

/**
 * IoU between two boxes in xyxy pixel coords on the letterboxed canvas.
 * @param a - Box A
 * @param b - Box B
 * @returns Intersection over union
 */
export function iou(
  a: { x1: number; y1: number; x2: number; y2: number },
  b: { x1: number; y1: number; x2: number; y2: number }
): number {
  const x1 = Math.max(a.x1, b.x1);
  const y1 = Math.max(a.y1, b.y1);
  const x2 = Math.min(a.x2, b.x2);
  const y2 = Math.min(a.y2, b.y2);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const areaA = Math.max(0, a.x2 - a.x1) * Math.max(0, a.y2 - a.y1);
  const areaB = Math.max(0, b.x2 - b.x1) * Math.max(0, b.y2 - b.y1);
  const union = areaA + areaB - inter;
  return union <= 0 ? 0 : inter / union;
}

/**
 * Non-maximum suppression for detections in letterbox pixel space.
 * @param boxes - Candidate detections
 * @param iouThreshold - IoU threshold
 * @returns Kept detections
 */
export function nms(
  boxes: Array<{
    classId: number;
    confidence: number;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }>,
  iouThreshold: number
): typeof boxes {
  const sorted = [...boxes].sort((a, b) => b.confidence - a.confidence);
  const kept: typeof boxes = [];
  while (sorted.length > 0) {
    const current = sorted.shift();
    if (!current) break;
    kept.push(current);
    for (let i = sorted.length - 1; i >= 0; i--) {
      const candidate = sorted[i];
      if (!candidate) continue;
      if (candidate.classId !== current.classId) continue;
      if (iou(current, candidate) >= iouThreshold) {
        sorted.splice(i, 1);
      }
    }
  }
  return kept;
}

/**
 * Parses YOLO output tensor `[1, 84, 8400]` into filtered detections.
 * @param output - Raw model output
 * @param meta - Letterbox metadata
 * @param confThreshold - Min confidence
 * @param iouThreshold - NMS IoU
 * @returns Normalized detections
 */
export function postprocess(
  output: ort.Tensor,
  meta: LetterboxMeta,
  confThreshold: number,
  iouThreshold: number
): Detection[] {
  const data = output.data as Float32Array;
  const dims = output.dims;
  // Expected [1, 84, 8400] — channels-first
  const channels = Number(dims[1] ?? 84);
  const anchors = Number(dims[2] ?? 8400);
  const numClasses = channels - 4;

  const candidates: Array<{
    classId: number;
    confidence: number;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }> = [];

  for (let i = 0; i < anchors; i++) {
    let bestClass = 0;
    let bestScore = -1;
    for (let c = 0; c < numClasses; c++) {
      const score = data[(4 + c) * anchors + i] ?? 0;
      if (score > bestScore) {
        bestScore = score;
        bestClass = c;
      }
    }
    if (bestScore < confThreshold) continue;

    const cx = data[0 * anchors + i] ?? 0;
    const cy = data[1 * anchors + i] ?? 0;
    const w = data[2 * anchors + i] ?? 0;
    const h = data[3 * anchors + i] ?? 0;
    candidates.push({
      classId: bestClass,
      confidence: bestScore,
      x1: cx - w / 2,
      y1: cy - h / 2,
      x2: cx + w / 2,
      y2: cy + h / 2,
    });
  }

  const kept = nms(candidates, iouThreshold);
  return kept
    .map((box) => {
      const x1 = (box.x1 - meta.padX) / meta.scale;
      const y1 = (box.y1 - meta.padY) / meta.scale;
      const x2 = (box.x2 - meta.padX) / meta.scale;
      const y2 = (box.y2 - meta.padY) / meta.scale;
      const nx = Math.max(0, Math.min(1, x1 / meta.origWidth));
      const ny = Math.max(0, Math.min(1, y1 / meta.origHeight));
      const nw = Math.max(0, Math.min(1, (x2 - x1) / meta.origWidth));
      const nh = Math.max(0, Math.min(1, (y2 - y1) / meta.origHeight));
      return {
        classId: box.classId,
        className: classNameForId(box.classId),
        confidence: box.confidence,
        bbox: { x: nx, y: ny, width: nw, height: nh },
      };
    })
    .sort((a, b) => b.confidence - a.confidence);
}

/**
 * Runs YOLO inference on an image buffer.
 * @param session - Loaded ONNX session
 * @param imageBuffer - JPEG/PNG bytes
 * @returns Detections sorted by confidence
 */
export async function runInference(
  session: ort.InferenceSession,
  imageBuffer: Buffer
): Promise<Detection[]> {
  const confThreshold = Number(process.env.DETECTION_CONFIDENCE_THRESHOLD ?? 0.25);
  const iouThreshold = Number(process.env.DETECTION_NMS_IOU_THRESHOLD ?? 0.45);
  const { tensorData, meta } = await preprocessImage(imageBuffer);
  const inputName = session.inputNames[0] ?? "images";
  const tensor = new ort.Tensor("float32", tensorData, [1, 3, INPUT_SIZE, INPUT_SIZE]);
  const results = await session.run({ [inputName]: tensor });
  const outputName = session.outputNames[0];
  if (!outputName) {
    return [];
  }
  const output = results[outputName];
  if (!output) {
    return [];
  }
  return postprocess(output, meta, confThreshold, iouThreshold);
}

/**
 * Draws detection boxes on an image and returns JPEG bytes.
 * @param imageBuffer - Source image
 * @param detections - Detections to draw
 * @returns Annotated JPEG buffer
 */
export async function annotateImage(
  imageBuffer: Buffer,
  detections: Detection[]
): Promise<Buffer> {
  const meta = await sharp(imageBuffer).metadata();
  const width = meta.width ?? 640;
  const height = meta.height ?? 640;

  const rects = detections
    .map((d) => {
      const x = Math.round(d.bbox.x * width);
      const y = Math.round(d.bbox.y * height);
      const w = Math.round(d.bbox.width * width);
      const h = Math.round(d.bbox.height * height);
      const label = `${d.className} ${(d.confidence * 100).toFixed(0)}%`;
      return `
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#ff3b30" stroke-width="3"/>
        <rect x="${x}" y="${Math.max(0, y - 22)}" width="${Math.min(width - x, label.length * 8 + 12)}" height="22" fill="#ff3b30"/>
        <text x="${x + 6}" y="${Math.max(14, y - 6)}" fill="#fff" font-size="14" font-family="sans-serif">${label}</text>
      `;
    })
    .join("");

  const svg = Buffer.from(
    `<svg width="${width}" height="${height}">${rects}</svg>`
  );

  return sharp(imageBuffer)
    .composite([{ input: svg, top: 0, left: 0 }])
    .jpeg({ quality: 85 })
    .toBuffer();
}
