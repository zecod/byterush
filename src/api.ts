import { invoke } from "@tauri-apps/api/core";

/** "waiting": handed over by the browser, on hold until the user answers its "New download" window. */
export type Status = "queued" | "connecting" | "waiting" | "downloading" | "finishing" | "paused" | "completed" | "error";
export type Category = "general" | "compressed" | "documents" | "music" | "programs" | "video";

export interface Segment {
  start: number;
  end: number;
  downloaded: number;
}

export interface Download {
  id: string;
  url: string;
  file_name: string;
  dir: string;
  category: Category;
  size: number | null;
  resumable: boolean;
  connections: number;
  segments: Segment[];
  status: Status;
  error: string | null;
  added_at: number;
  completed_at: number | null;
  part_path: string | null;
  segment_count: number;
  layout: "single" | "parts";
  finishing: { stage: "rebuilding" | "moving"; done: number; total: number } | null;
  downloaded: number;
  speed: number;
  eta: number | null;
  active_connections: number;
  /** Connections the server refused that wait to try again. */
  refused_connections: number;
}

export interface Settings {
  download_dir: string;
  temp_dir: string;
  category_subfolders: boolean;
  connections: number;
  max_active: number;
  speed_limit_kbps: number;
  monitor_clipboard: boolean;
  browser_integration: boolean;
  retries: number;
  theme: "system" | "dark" | "light";
  /** Empty = the built-in browser user-agent. */
  user_agent: string;
  resume_on_startup: boolean;
  /** Ask where to save a browser download, in the "New download" window, before it goes on. */
  ask_before_download: boolean;
  /** Leave downloads smaller than `small_file_limit_mb` to the browser (off by default). */
  leave_small_to_browser: boolean;
  small_file_limit_mb: number;
  /** When the extension last checked in (ms, 0: never) and from which browser; kept by the app. */
  extension_seen_ms: number;
  extension_browser: string;
  setup_hint_dismissed: boolean;
  /** Look for a newer version at the start and every few hours (see updates.ts). */
  check_updates: boolean;
}

export interface ProbeInfo {
  url: string;
  final_url: string;
  file_name: string;
  size: number | null;
  resumable: boolean;
  content_type: string | null;
  category: Category;
  dir: string;
}

export interface AddRequest {
  url: string;
  file_name?: string;
  dir?: string;
  connections?: number;
  size?: number | null;
  start: boolean;
}

/** The answer from a "New download" window; empty fields keep what the download has. */
export interface Confirmation {
  file_name?: string;
  dir?: string;
  connections?: number;
  /** Start now; otherwise it stays paused for later. */
  start: boolean;
}

export interface DiskSpace {
  free: number;
  total: number;
}

export interface BridgeStatus {
  listening: boolean;
  port: number;
  error: string | null;
  extension_ids: string[];
  /** Since this start of the app: when, from which browser and in which version it checked in. */
  extension_seen_ms: number | null;
  extension_browser: string | null;
  extension_version: string | null;
}

/** A browser the extension can be installed in, found on this computer. */
export interface Browser {
  /** "chrome", "edge", "brave", "vivaldi", "opera", "chromium", or "other:<name>" for another
   * Chromium-based browser found as the default one (Arc, Helium…). */
  id: string;
  name: string;
  extensions_page: string;
  /** The system's default web browser (listed first). */
  default: boolean;
}

export interface TempFiles {
  /** Where new partial files go. */
  dir: string;
  files: { path: string; size: number; leftover: boolean }[];
}

export interface Delta {
  full: boolean;
  upserts: Download[];
  removed: string[];
}

export const api = {
  probe: (url: string) => invoke<ProbeInfo>("probe_url", { url }),
  add: (request: AddRequest) => invoke<string>("add_download", { request }),
  addMany: (requests: AddRequest[]) => invoke<{ ids: string[]; errors: string[] }>("add_downloads", { requests }),
  sync: () => invoke<void>("sync_downloads"),
  refresh: (id: string, url: string) => invoke<void>("refresh_download", { id, url }),
  get: (id: string) => invoke<Download | null>("get_download", { id }),
  pause: (ids: string[]) => invoke<void>("pause_downloads", { ids }),
  resume: (ids: string[]) => invoke<void>("resume_downloads", { ids }),
  remove: (ids: string[], deleteFiles: boolean) => invoke<void>("remove_downloads", { ids, deleteFiles }),
  getSettings: () => invoke<Settings>("get_settings"),
  saveSettings: (settings: Settings) => invoke<void>("save_settings", { settings }),
  open: (id: string) => invoke<void>("open_download", { id }),
  reveal: (id: string) => invoke<void>("reveal_download", { id }),
  bridgeStatus: () => invoke<BridgeStatus>("bridge_status"),
  openExtensionFolder: () => invoke<string>("open_extension_folder"),
  extensionFolder: () => invoke<string | null>("extension_folder"),
  installedBrowsers: () => invoke<Browser[]>("installed_browsers"),
  /** In a new window of the browser already running (its last used profile), or by starting it. */
  openExtensionsPage: (id: Browser["id"]) => invoke<void>("open_extensions_page", { id }),
  /** A web page (the store listing) in that browser, the same way. */
  openInBrowser: (id: Browser["id"], url: string) => invoke<void>("open_in_browser", { id, url }),
  /** Returns the file name the download got (" (1)" added when the folder has that name). */
  confirm: (id: string, choice: Confirmation) => invoke<string>("confirm_download", { id, choice }),
  /** "Cancel" in the "New download" window: drop the download and what it wrote. */
  cancelAsked: (id: string) => invoke<void>("cancel_download", { id }),
  /** The download the "New download" window should show now. */
  askingNow: () => invoke<string | null>("asking_now"),
  /** Show the "New download" window again for a download waiting for an answer. */
  ask: (id: string) => invoke<void>("ask_download", { id }),
  diskSpace: (dir: string) => invoke<DiskSpace | null>("disk_space", { dir }),
  /** Byterush's partial files on disk; `leftover` ones belong to no download on the list. */
  tempFiles: () => invoke<TempFiles>("temp_files"),
  /** Delete the leftover partial files; returns the bytes freed. */
  cleanTempFiles: () => invoke<number>("clean_temp_files"),
  openTempFolder: () => invoke<void>("open_temp_folder"),
};

export const isActive = (s: Status) => s === "downloading" || s === "connecting";
/** Busy in any way, including the final rebuild/move (which can't be paused). */
export const isWorking = (s: Status) => isActive(s) || s === "finishing";
/** Not started yet: in the queue, or waiting for the user's answer. */
export const isPending = (s: Status) => s === "queued" || s === "waiting";

export function formatBytes(n: number | null | undefined): string {
  if (n == null) return "Unknown";
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 100 ? 0 : v >= 10 ? 1 : 2)} ${units[i]}`;
}

/** A percentage of 0..100, rounded down so a part that is not finished never reads 100%. */
export function formatPercent(pct: number, digits = 0): string {
  const k = 10 ** digits;
  return `${(Math.floor(pct * k) / k).toFixed(digits)}%`;
}

export const formatSpeed = (bps: number) => (bps > 0 ? `${formatBytes(Math.round(bps))}/s` : "");

export function formatEta(seconds: number | null): string {
  if (seconds == null || !isFinite(seconds)) return "";
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  const h = Math.floor(s / 3600);
  return h >= 48 ? `${Math.floor(h / 24)}d` : `${h}h ${Math.floor((s % 3600) / 60)}m`;
}

export function formatDate(ms: number): string {
  const d = new Date(ms);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString([], { day: "2-digit", month: "short" });
}

export const statusLabel: Record<Status, string> = {
  queued: "Queued",
  connecting: "Connecting",
  waiting: "Waiting for you",
  downloading: "Downloading",
  finishing: "Finishing",
  paused: "Paused",
  completed: "Done",
  error: "Error",
};

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);

/**
 * The extension's item id on the Chrome Web Store, "" until the listing exists (the store assigns
 * it at the first upload; see docs/CHROME_WEB_STORE.md). Without it the setup guide shows the
 * folder steps only.
 */
export const STORE_ID = "";
export const STORE_URL = STORE_ID ? `https://chromewebstore.google.com/detail/${STORE_ID}` : "";

/** Shortcut label in the platform's style: "⌘N" on macOS, "Ctrl+N" elsewhere. */
export const shortcut = (key: string) => (isMac ? `⌘${key.toUpperCase()}` : `Ctrl+${key.toUpperCase()}`);

/** "Rebuilding 45%" / "Moving 12%" while a finished download is written into place. */
export function finishingLabel(d: Download): string | null {
  const f = d.finishing;
  if (d.status !== "finishing") return null;
  if (!f || !f.total) return "Finishing";
  return `${f.stage === "moving" ? "Moving" : "Rebuilding"} ${Math.floor((f.done / f.total) * 100)}%`;
}

/** Up to four letters for the file's tile, "ISO", "MP4"; "" when the name has no short extension. */
export function extension(name: string): string {
  const m = name.match(/\.([a-z0-9]{1,4})$/i);
  return m ? m[1].toUpperCase() : "";
}

/** The engine's messages start in lower case ("the link has expired"): as a sentence of their own. */
export function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function progress(d: Download): number | null {
  if (d.status === "completed" || d.status === "finishing") return 1;
  if (!d.size) return null;
  return Math.min(1, d.downloaded / d.size);
}

/** Expand `http://x/img*.jpg` into numbered URLs (IDM-style batch download). */
export function expandBatch(pattern: string, from: number, to: number, pad: number): string[] {
  if (!pattern.includes("*") || to < from) return [];
  const count = Math.min(to - from + 1, 10000);
  return Array.from({ length: count }, (_, i) => pattern.replace("*", String(from + i).padStart(pad, "0")));
}
