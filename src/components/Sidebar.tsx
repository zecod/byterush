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

const COLUMNS = 25;
const ROWS = 8;
const DOT = 7.2;

/** Total throughput over the last minute, as columns of dots as high as the speed. */
function Sparkline({ samples }: { samples: number[] }) {
  const max = Math.max(1, ...samples);
  const step = samples.length / COLUMNS;
  return (
    <svg className="sparkline" viewBox={`0 0 ${COLUMNS * DOT} ${ROWS * DOT}`} aria-hidden>
      {Array.from({ length: COLUMNS }, (_, i) => {
        const v = Math.max(...samples.slice(Math.floor(i * step), Math.floor((i + 1) * step)));
        // one dot stays when nothing moves, so the card shows a line and not a hole
        const dots = Math.max(1, Math.round((v / max) * ROWS));
        const x = (i + 0.5) * DOT;
        const y = (ROWS - 0.5) * DOT;
        return <line key={i} x1={x} x2={x} y1={y} y2={y - (dots - 1) * DOT - 0.01} strokeDasharray={`0 ${DOT}`} />;
      })}
    </svg>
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
