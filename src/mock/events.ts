import type {
  DefectClass,
  Detection,
  InspectionEvent,
  LineId,
} from "../types";
import { DIAMETER_NOMINAL_MM } from "../types";
import { pick, range, weighted } from "../lib/rng";

let seq = 0;

const CLASS_WEIGHTS: Record<LineId, [DefectClass, number][]> = {
  ritz_crackers: [
    ["burnt", 24],
    ["color_deviation", 22],
    ["broken", 22],
    ["diameter_out_of_spec", 18],
    ["half_cookie", 14],
  ],
  oreo_cookies: [["damaged", 100]],
  chips_ahoy_packaging: [
    ["cut", 30],
    ["crush", 28],
    ["scuff", 26],
    ["open_flap", 16],
  ],
};

export function passScore(rng: () => number): number {
  return Math.min(0.42, 0.06 + 0.24 * rng() * rng() + rng() * 0.05);
}

export function rejectScore(rng: () => number, threshold: number): number {
  return Math.min(0.985, threshold + 0.03 + (0.95 - threshold) * rng() ** 1.6);
}

function makeDetection(
  rng: () => number,
  line: LineId,
  cls: DefectClass,
): Detection {
  /* items sit near frame center; boxes land on the item */
  const w = range(rng, 0.12, 0.3);
  const h = range(rng, 0.1, 0.26);
  const x = range(rng, 0.28, 0.66 - w / 2);
  const y = range(rng, 0.26, 0.68 - h / 2);
  const det: Detection = {
    class: cls,
    confidence: range(rng, 0.62, 0.97),
    bbox: [x, y, w, h],
  };
  if (line === "ritz_crackers" || line === "oreo_cookies") {
    let d = DIAMETER_NOMINAL_MM + range(rng, -1.6, 1.6);
    if (cls === "diameter_out_of_spec") {
      d =
        DIAMETER_NOMINAL_MM +
        (rng() > 0.5 ? 1 : -1) * range(rng, 3.4, 7.2);
    }
    det.measurements = { diameter_mm: Math.round(d * 10) / 10 };
  }
  return det;
}

const VLM_TEMPLATES: Record<DefectClass, (rng: () => number, det?: Detection) => string> = {
  cut: (rng) =>
    `Wrapper film shows a ${range(rng, 4, 26).toFixed(0)} mm cut along the ${pick(rng, ["upper", "lower", "leading", "trailing"])} edge. Inner foil is exposed and the cut crosses the print area. Recommend reject and inspect the film feed tension on this lane.`,
  crush: (rng) =>
    `Package is visibly deformed on the ${pick(rng, ["left", "right", "center"])} section with multiple crease folds. Product inside is likely fractured. Recommend reject and check the transfer guide clearance upstream of the wrapper.`,
  scuff: (rng) =>
    `Wrapper print is abraded over a ${range(rng, 8, 30).toFixed(0)} mm patch on the ${pick(rng, ["left", "right", "center"])} face; the film is dulled and part of the artwork is worn through. Recommend reject and check for a dragging guide rail on this lane.`,
  open_flap: (rng) =>
    `The ${pick(rng, ["leading", "trailing"])} end flap is open with a visible ${range(rng, 2, 9).toFixed(0)} mm gap. Package integrity is compromised and shelf life cannot be guaranteed. Recommend reject and check sealer jaw temperature.`,
  burnt: (rng) =>
    `Cracker surface shows dark charring over roughly ${range(rng, 15, 55).toFixed(0)} percent of the face, concentrated at the ${pick(rng, ["rim", "center", "left side", "right side"])}. Color is well outside the accepted bake window. Recommend reject and review zone ${pick(rng, ["2", "3", "4"])} oven temperature.`,
  color_deviation: (rng) =>
    `Bake color is ${pick(rng, ["noticeably paler", "noticeably darker"])} than the reference standard across the whole surface. This suggests ${pick(rng, ["a short bake time", "an extended bake time", "uneven oven airflow"])}. Recommend reject and monitor the next batches from this oven row.`,
  diameter_out_of_spec: (rng, det) =>
    `Measured diameter is ${det?.measurements?.diameter_mm?.toFixed(1) ?? range(rng, 39, 55).toFixed(1)} mm against a ${DIAMETER_NOMINAL_MM} mm nominal. The deviation exceeds tolerance, which points to dough portioning drift. Recommend reject and check the depositor calibration.`,
  broken: (rng) =>
    `Cracker is fractured into ${pick(rng, ["two", "three", "several"])} pieces with visible crumb debris on the belt. Damage pattern suggests impact ${pick(rng, ["at the oven exit transfer", "on the cooling conveyor"])}. Recommend reject and inspect the transfer drop height.`,
  half_cookie: () =>
    `Roughly half of the cracker is missing with a clean break line. The missing portion was not found in frame, so it may be lodged upstream. Recommend reject and check the oven exit scraper.`,
  damaged: (rng) =>
    `Cookie is classified damaged with visible ${pick(rng, ["chipping at the edge", "a surface crack", "a missing bite", "broken wafer"])}. The outline deviates from an intact disc. Recommend reject and inspect the transfer handling upstream.`,
};

export function vlmText(
  rng: () => number,
  cls: DefectClass,
  det?: Detection,
): string {
  return VLM_TEMPLATES[cls](rng, det);
}

export interface MakeEventOpts {
  verdict: "pass" | "reject";
  threshold: number;
  /* historical events get a resolved report immediately */
  resolveVlm?: boolean;
}

export function makeEvent(
  rng: () => number,
  line: LineId,
  timestamp: number,
  opts: MakeEventOpts,
): InspectionEvent {
  const id = `evt_${timestamp.toString(36)}_${(seq++).toString(36)}`;
  const reject = opts.verdict === "reject";
  const detections: Detection[] = [];
  if (reject) {
    const primary = weighted(rng, CLASS_WEIGHTS[line]);
    detections.push(makeDetection(rng, line, primary));
    if (rng() < 0.18) {
      const secondary = weighted(rng, CLASS_WEIGHTS[line]);
      if (secondary !== primary)
        detections.push(makeDetection(rng, line, secondary));
    }
  }
  const skipped = reject && rng() < 0.05;
  const ready = reject && opts.resolveVlm && !skipped;
  return {
    id,
    timestamp,
    line,
    verdict: opts.verdict,
    anomaly_score: reject ? rejectScore(rng, opts.threshold) : passScore(rng),
    detections,
    image_url: `mock://capture/${id}`,
    heatmap_url: `mock://heatmap/${id}`,
    vlm_report: ready ? vlmText(rng, detections[0].class, detections[0]) : null,
    vlm_report_status: !reject
      ? "skipped"
      : ready
        ? "ready"
        : skipped
          ? "skipped"
          : "pending",
  };
}
