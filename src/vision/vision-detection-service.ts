import type { Detection as InferenceDetection } from "@/vision/inference.js";

export interface VisionDetection {
  class_name: string;
  confidence: number;
  bbox: [number, number, number, number];
}

export interface VisionDetectionResult {
  detections: VisionDetection[];
  source: "demo_adapter" | "yolo" | "none";
}

/**
 * Pluggable vision detection interface (YOLO or demo adapter).
 */
export interface VisionDetectionService {
  /**
   * Analyzes an image buffer and returns normalized detections.
   * @param imageBuffer - JPEG/PNG bytes
   * @param hint - Optional demo asset hint (e.g. violation-drywall)
   */
  detect(imageBuffer: Buffer, hint?: string): Promise<VisionDetectionResult>;
}

/**
 * Deterministic demo adapter — NOT production AI.
 * Clearly separated so demo results are never claimed as live model output.
 */
export class DemoVisionAdapter implements VisionDetectionService {
  /**
   * @param imageBuffer - Unused for deterministic demo (kept for interface parity)
   * @param hint - Asset name / scenario key
   */
  async detect(
    _imageBuffer: Buffer,
    hint = "auto"
  ): Promise<VisionDetectionResult> {
    const key = hint.toLowerCase();
    if (key.includes("drywall") || key.includes("violation")) {
      return {
        source: "demo_adapter",
        detections: [
          {
            class_name: "drywall",
            confidence: 0.91,
            bbox: [0.22, 0.18, 0.78, 0.82],
          },
        ],
      };
    }
    if (key.includes("electrical") || key.includes("valid")) {
      return {
        source: "demo_adapter",
        detections: [
          {
            class_name: "electrical",
            confidence: 0.94,
            bbox: [0.25, 0.3, 0.7, 0.75],
          },
        ],
      };
    }
    return {
      source: "demo_adapter",
      detections: [
        {
          class_name: "drywall",
          confidence: 0.91,
          bbox: [0.22, 0.18, 0.78, 0.82],
        },
      ],
    };
  }
}

/**
 * Converts VisionDetection bbox [x1,y1,x2,y2] normalized to inference Detection shape.
 * @param items - Vision detections
 * @returns Inference detections
 */
export function toInferenceDetections(
  items: VisionDetection[]
): InferenceDetection[] {
  return items.map((d, i) => {
    const [x1, y1, x2, y2] = d.bbox;
    return {
      classId: i,
      className: d.class_name,
      confidence: d.confidence,
      bbox: {
        x: x1,
        y: y1,
        width: Math.max(0, x2 - x1),
        height: Math.max(0, y2 - y1),
      },
    };
  });
}

/**
 * Factory: demo adapter by default; set VISION_PROVIDER=yolo later to swap.
 * @returns VisionDetectionService
 */
export function createVisionDetectionService(): VisionDetectionService {
  const provider = (process.env.VISION_PROVIDER ?? "demo").toLowerCase();
  if (provider === "yolo") {
    // Production YOLO path plugs in here without changing SequenceEngine.
    return new DemoVisionAdapter();
  }
  return new DemoVisionAdapter();
}
