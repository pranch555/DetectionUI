import type { Detection, EventPage, InspectionEvent } from "../../types";
import { DEFECT_COLORS, DEFECT_LABELS } from "../../types";
import {
  Button,
  EmptyState,
  LineBadge,
  Panel,
  VerdictBadge,
} from "../../components/ui";
import { CookieSnapshot } from "../../components/CookieSnapshot";
import { fmtConfidence, fmtDateTime, fmtInt, fmtScore } from "../../lib/format";
import { PAGE_SIZE } from "./filters";

/* Reverse-chronological investigation table over flagged items. */

const COLUMNS = [
  "Time",
  "Line",
  "Verdict",
  "Defect",
  "Confidence",
  "Score",
  "Capture",
];

function primaryDetection(e: InspectionEvent): Detection | null {
  let best: Detection | null = null;
  for (const d of e.detections) {
    if (best === null || d.confidence > best.confidence) best = d;
  }
  return best;
}

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 8 }, (_, i) => (
        <tr key={i} className="border-b border-hairline">
          {[76, 64, 48, 104, 36, 40].map((w, j) => (
            <td key={j} className="px-3 py-4">
              <div
                className="h-3 animate-pulse rounded-sm bg-raised"
                style={{ width: w }}
              />
            </td>
          ))}
          <td className="px-3 py-1.5">
            <div className="h-10 w-14 animate-pulse rounded-sm bg-raised" />
          </td>
        </tr>
      ))}
    </>
  );
}

function EventRow({
  event,
  selected,
  onSelect,
}: {
  event: InspectionEvent;
  selected: boolean;
  onSelect: (e: InspectionEvent) => void;
}) {
  const primary = primaryDetection(event);
  const extra = event.detections.length - 1;
  return (
    <tr
      onClick={() => onSelect(event)}
      className={`cursor-pointer border-b border-hairline transition-colors ${
        selected ? "bg-raised" : "hover:bg-raised/60"
      }`}
    >
      <td className="tnum whitespace-nowrap px-3 py-1.5 text-[12px] text-ink2">
        {fmtDateTime(event.timestamp)}
      </td>
      <td className="whitespace-nowrap px-3 py-1.5">
        <LineBadge line={event.line} />
      </td>
      <td className="px-3 py-1.5">
        <VerdictBadge verdict={event.verdict} />
      </td>
      <td className="whitespace-nowrap px-3 py-1.5">
        {primary ? (
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: DEFECT_COLORS[primary.class] }}
            />
            <span className="text-[12px] text-ink">
              {DEFECT_LABELS[primary.class]}
            </span>
            {extra > 0 && (
              <span className="tnum text-[10px] text-mute">+{extra}</span>
            )}
          </span>
        ) : (
          <span className="text-[12px] text-faint">none</span>
        )}
      </td>
      <td className="tnum px-3 py-1.5 text-[12px] text-ink2">
        {primary ? fmtConfidence(primary.confidence) : "-"}
      </td>
      <td className="tnum px-3 py-1.5 text-[12px] text-ink">
        {fmtScore(event.anomaly_score)}
      </td>
      <td className="px-3 py-1.5">
        <div className="h-10 w-14 overflow-hidden rounded-sm border border-hairline">
          <CookieSnapshot event={event} className="h-full w-full" />
        </div>
      </td>
    </tr>
  );
}

export function EventTable({
  page,
  loading,
  offset,
  onPrev,
  onNext,
  selectedId,
  onSelect,
}: {
  page: EventPage | null;
  loading: boolean;
  offset: number;
  onPrev: () => void;
  onNext: () => void;
  selectedId: string | null;
  onSelect: (e: InspectionEvent) => void;
}) {
  const total = page?.total ?? 0;
  const rows = page?.events ?? [];
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + PAGE_SIZE, total);

  return (
    <Panel
      title="Defect events"
      padded={false}
      actions={
        <span className="tnum text-[11px] text-mute">
          {loading ? "loading" : `${fmtInt(total)} matching`}
        </span>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-hairline">
              {COLUMNS.map((c) => (
                <th
                  key={c}
                  className="eyebrow whitespace-nowrap px-3 py-2 !text-[10px]"
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <SkeletonRows />
            ) : (
              rows.map((e) => (
                <EventRow
                  key={e.id}
                  event={e}
                  selected={e.id === selectedId}
                  onSelect={onSelect}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
      {!loading && rows.length === 0 && (
        <EmptyState
          title="No events match these filters"
          hint="Widen the date range or clear a defect class to see more history."
        />
      )}
      <footer className="flex items-center justify-between border-t border-hairline px-3 py-2">
        <span className="tnum text-[11px] text-mute">
          {fmtInt(from)}-{fmtInt(to)} of {fmtInt(total)}
        </span>
        <div className="flex items-center gap-2">
          <Button onClick={onPrev} disabled={loading || offset === 0}>
            Prev
          </Button>
          <Button
            onClick={onNext}
            disabled={loading || offset + PAGE_SIZE >= total}
          >
            Next
          </Button>
        </div>
      </footer>
    </Panel>
  );
}
