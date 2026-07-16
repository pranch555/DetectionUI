import type { StageLatency } from "../../types";

/* Pipeline stage metadata shared by the latency panel and the model
   registry. Order matches the pipeline. */

export interface StageMeta {
  key: keyof StageLatency;
  name: string;
  role: string;
  onPath: boolean;
}

export const STAGES: StageMeta[] = [
  {
    key: "efficientad",
    name: "EfficientAD",
    role: "Anomaly detection, on path",
    onPath: true,
  },
  {
    key: "yolo",
    name: "YOLO",
    role: "Defect localization, on path",
    onPath: true,
  },
  {
    key: "vlm",
    name: "Qwen3-VL",
    role: "Defect reports, off path, async",
    onPath: false,
  },
];
