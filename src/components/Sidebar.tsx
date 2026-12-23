import type { Category, Download } from "../api";
import { formatSpeed, isActive, isPending, isWorking } from "../api";
import { categoryLabel } from "./icons";

export type Filter = "all" | "active" | "unfinished" | "completed" | `cat:${Category}`;

export function matches(d: Download, f: Filter): boolean {
  switch (f) {
    case "all":
      return true;
    case "active":
      return isWorking(d.status) || isPending(d.status);
    case "unfinished":
      return d.status !== "completed";
    case "completed":
      return d.status === "completed";
    default:
      return d.category === f.slice(4);
  }
}

const views: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "unfinished", label: "Unfinished" },
  { id: "completed", label: "Completed" },
];

const categories: Category[] = ["video", "music", "documents", "compressed", "programs", "general"];

const W = 190;
const H = 46;

/** Total throughput over the last minute: a pencil line, drawn twice like a hand does, filled in below. */
function Sparkline({ samples }: { samples: number[] }) {
  const max = Math.max(1, ...samples);
  // the hand's wobble hangs on the place in the graph, so the line doesn't shiver as it moves on
  const line = (seed: number, by: number) =>
    samples.map((v, i) => `${i ? "L" : "M"}${((i / (samples.length - 1)) * W).toFixed(1)} ${(H - 1 - (v / max) * (H - 4) + Math.sin(i * seed) * by).toFixed(1)}`).join("");
  return (
    <svg className="sparkline" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
      <path className="area" d={`${line(2.4, 0.5)}V${H}H0Z`} />
      <path d={line(2.4, 0.5)} />
      <path className="again" d={line(1.7, 1.1)} />
    </svg>
  );
}

/** One lane's parts, again every 400 px: [top, length]. */
const PARTS = [
  [[20, 24], [150, 14], [290, 20]],
  [[70, 16], [205, 28], [350, 14]],
  [[5, 14], [110, 22], [250, 16]],
  [[45, 26], [180, 14], [320, 24]],
];

/** The pipes from the menu to the speed. Parts run through them while something downloads. */
function Flow({ running }: { running: boolean }) {
  return (
    <div className="flow" aria-hidden>
      {running && (
        <svg>
          <pattern id="parts" width="124" height="400" patternUnits="userSpaceOnUse">
            {PARTS.map((lane, i) => lane.map(([y, h]) => <rect key={`${i} ${y}`} x={10.5 + i * 30} y={y} width="13" height={h} rx="3" />))}
          </pattern>
          <path fill="url(#parts)" d="M0 0H124V4000H0Z" />
        </svg>
      )}
    </div>
  );
}

interface Props {
  downloads: Download[];
  filter: Filter;
  onFilter: (f: Filter) => void;
  speedHistory: number[];
  speedLimitKbps: number;
}

export function Sidebar({ downloads, filter, onFilter, speedHistory, speedLimitKbps }: Props) {
  const counts = new Map<Filter, number>();
  for (const d of downloads) {
    counts.set("all", (counts.get("all") ?? 0) + 1);
    if (isWorking(d.status) || isPending(d.status)) counts.set("active", (counts.get("active") ?? 0) + 1);
    if (d.status === "completed") counts.set("completed", (counts.get("completed") ?? 0) + 1);
    else counts.set("unfinished", (counts.get("unfinished") ?? 0) + 1);
    const c: Filter = `cat:${d.category}`;
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const totalSpeed = speedHistory[speedHistory.length - 1] ?? 0;
  const [amount, unit] = (formatSpeed(totalSpeed) || "0 KB/s").split(" ");
  const running = downloads.filter((d) => isActive(d.status)).length;

  const item = (id: Filter, label: string) => (
    <button key={id} className={`nav-item ${filter === id ? "selected" : ""}`} aria-pressed={filter === id} onClick={() => onFilter(id)}>
      <span>{label}</span>
      <span className="nav-count">{counts.get(id) ?? 0}</span>
    </button>
  );

  return (
    <aside className="sidebar">
      <nav>
        {views.map((v) => item(v.id, v.label))}
        <div className="nav-heading">Categories</div>
        {categories.map((c) => item(`cat:${c}`, categoryLabel[c]))}
      </nav>
      <Flow running={running > 0} />
      <div className="speed-card">
        <div>
          {running === 0 ? "Nothing running" : `${running} download${running > 1 ? "s" : ""} running`}
          {speedLimitKbps > 0 && `, cap ${speedLimitKbps} KB/s`}
        </div>
        <div className="speed-value">
          {amount}
          <span>{unit}</span>
        </div>
        <Sparkline samples={speedHistory} />
      </div>
    </aside>
  );
}
