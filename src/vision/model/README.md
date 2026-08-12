# YOLO Model Setup

## Variants

| Model | Speed | Accuracy | Use |
|---|---|---|---|
| **yolov8n** (nano) | Fastest | Good enough for edge | Jetson Orin Nano / default |
| yolov8s | Fast | Better | Cloud API when latency OK |
| yolov8m | Medium | High | Offline QA / fine-tune base |

Default for this repo: **yolov8n.onnx**.

## Export from Ultralytics (one-time, elsewhere)

```bash
pip install ultralytics
yolo export model=yolov8n.pt format=onnx imgsz=640
```

Upload the resulting `yolov8n.onnx` to Supabase Storage (or any HTTPS URL), then set:

```env
MODEL_DOWNLOAD_URL=https://.../yolov8n.onnx
MODEL_CHECKSUM_SHA256=<sha256 hex>
MODEL_PATH=./src/vision/model/yolov8n.onnx
```

Download locally:

```bash
npm run model:download
```

## Relevant COCO classes

Useful out-of-the-box COCO IDs for job sites:

| ID | Class | Why |
|---|---|---|
| 0 | person | Worker presence |
| 2 | car | Site traffic |
| 7 | truck | Material delivery |
| 39 | bottle | Proxy for small containers |

## Custom construction classes (fine-tuned, IDs 80+)

Defined in `classes.ts`: `rebar`, `concrete_pour`, `electrical_conduit`, `plumbing_pipe`, `drywall_panel`, `scaffolding`, `formwork`, `masonry_block`.

### Fine-tuning with Roboflow

1. Create a Roboflow project; label images with the custom classes above.
2. Export YOLOv8 format dataset.
3. Train: `yolo train data=data.yaml model=yolov8n.pt epochs=100`
4. Export ONNX and update `MODEL_DOWNLOAD_URL` + checksum.
