import { describe, expect, it } from "vitest";

import { iou, nms, postprocess } from "@/vision/inference.js";
import type * as ort from "onnxruntime-node";

describe("inference helpers", () => {
  it("computes iou for overlapping boxes", () => {
    const score = iou(
      { x1: 0, y1: 0, x2: 10, y2: 10 },
      { x1: 5, y1: 5, x2: 15, y2: 15 }
    );
    expect(score).toBeCloseTo(25 / 175, 5);
  });

  it("applies nms and keeps highest confidence per class", () => {
    const kept = nms(
      [
        { classId: 80, confidence: 0.9, x1: 0, y1: 0, x2: 10, y2: 10 },
        { classId: 80, confidence: 0.8, x1: 1, y1: 1, x2: 11, y2: 11 },
        { classId: 83, confidence: 0.7, x1: 50, y1: 50, x2: 60, y2: 60 },
      ],
      0.45
    );
    expect(kept).toHaveLength(2);
    expect(kept[0]?.confidence).toBe(0.9);
  });

  it("postprocesses a synthetic YOLO tensor", () => {
    const anchors = 2;
    const channels = 88; // 4 box + 84 class scores (COCO + custom)
    const data = new Float32Array(channels * anchors);
    // box 0: cx,cy,w,h + class 80 score
    data[0 * anchors + 0] = 320;
    data[1 * anchors + 0] = 320;
    data[2 * anchors + 0] = 100;
    data[3 * anchors + 0] = 100;
    data[(4 + 80) * anchors + 0] = 0.9;
    // box 1: low confidence
    data[0 * anchors + 1] = 100;
    data[1 * anchors + 1] = 100;
    data[2 * anchors + 1] = 20;
    data[3 * anchors + 1] = 20;
    data[(4 + 0) * anchors + 1] = 0.1;

    const tensor = {
      data,
      dims: [1, channels, anchors],
    } as ort.Tensor;

    const detections = postprocess(
      tensor,
      {
        scale: 1,
        padX: 0,
        padY: 0,
        origWidth: 640,
        origHeight: 640,
      },
      0.25,
      0.45
    );

    expect(detections.length).toBe(1);
    expect(detections[0]?.classId).toBe(80);
    expect(detections[0]?.className).toBe("rebar");
  });
});
