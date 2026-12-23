import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  Cancel01Icon,
  Copy01Icon,
  DashboardSpeed01Icon,
  Delete02Icon,
  FolderOpenIcon,
  Link01Icon,
  Moon02Icon,
  LinkSquare02Icon,
  PauseCircleIcon,
  PauseIcon,
  PlayCircleIcon,
  PlayIcon,
  PuzzleIcon,
  Search01Icon,
  Settings02Icon,
  Sun03Icon,
} from "@hugeicons/core-free-icons";
import type { Browser, Delta, Download, Settings } from "./api";
import { api, isActive, isMac, isPending, isWorking, sentence, shortcut } from "./api";
import { AddDialog } from "./components/AddDialog";
import { DetailsPanel } from "./components/DetailsPanel";
import { DownloadTable } from "./components/DownloadTable";
import { Icon } from "./components/icons";
import { Logo } from "./components/Logo";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { browserList, ExtensionSetup } from "./components/ExtensionSetup";
import { ConfirmDelete } from "./components/Modal";
import { RefreshDialog } from "./components/RefreshDialog";
import { SettingsDialog } from "./components/SettingsDialog";
import { type Filter, matches, Sidebar } from "./components/Sidebar";
import { UpdateChip, WhatsNew } from "./components/Updates";
import { useUpdates } from "./updates";
import "./App.css";

interface Toast {
  id: number;
  kind: "info" | "success" | "error";
  text: string;
  actions?: { label: string; run: () => void }[];
}

const LIMIT_KEY = "byterush.lastSpeedLimit";
const HISTORY = 60;

function lastLimit(): number {
  try {
    return Number(localStorage.getItem(LIMIT_KEY)) || 1024;
  } catch {
    return 1024;
  }
}

export default function App() {
  // rows live in a Map fed by delta events; `rev` triggers re-renders
  const store = useRef(new Map<string, Download>());
  const [rev, setRev] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(true);
  const [addUrl, setAddUrl] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
  const [refreshFor, setRefreshFor] = useState<Download | null>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const [browsers, setBrowsers] = useState<Browser[]>([]);
  const [extensionSeen, setExtensionSeen] = useState(false);
  const [version, setVersion] = useState("");
  useEffect(() => {
    getVersion().then(setVersion).catch(() => {});
  }, []);
  const [menu, setMenu] = useState<{ x: number; y: number; d: Download } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [speedHistory, setSpeedHistory] = useState<number[]>(() => Array(HISTORY).fill(0));
  const searchRef = useRef<HTMLInputElement>(null);

  const toast = useCallback((t: Omit<Toast, "id">, ttl = 5000) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), ttl);
  }, []);
  const dismiss = (id: number) => setToasts((prev) => prev.filter((x) => x.id !== id));

  // a new download gets selected so its live view (speed, split, connections) opens right away
  const focusDownload = useCallback((id: string) => {
    setFilter("all");
    setQuery("");
    setSelected(new Set([id]));
    setAnchor(id);
    setShowDetails(true);
  }, []);
  const fail = useCallback((e: unknown) => toast({ kind: "error", text: String(e) }, 7000), [toast]);

  // the window starts hidden so it never flashes blank: show it once the first rows are drawn
  const shown = useRef(false);
  const reveal = useCallback(() => {
    if (shown.current) return;
    shown.current = true;
    getCurrentWindow()
      .show()
      .then(() => getCurrentWindow().setFocus())
      .catch(() => {});
  }, []);

  // full screen hides the macOS traffic lights, so the top bar drops the room it keeps for them
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    if (!isMac) return;
    const win = getCurrentWindow();
    const check = () => win.isFullscreen().then(setFullscreen).catch(() => {});
    check();
    const off = win.onResized(check);
    return () => {
      off.then((f) => f());
    };
  }, []);

  // live data
  useEffect(() => {
    // completions are grouped so a big batch shows one toast, not hundreds
    let finished: Download[] = [];
    let flushTimer: number | undefined;
    const flushFinished = () => {
      const list = finished;
      finished = [];
      const last = list[list.length - 1];
      if (!last) return;
      toast(
        {
          kind: "success",
          text: list.length === 1 ? `Done: ${last.file_name}` : `${list.length} downloads finished`,
          actions: [
            ...(list.length === 1 ? [{ label: "Open", run: () => api.open(last.id).catch(fail) }] : []),
            { label: "Show in folder", run: () => api.reveal(last.id).catch(fail) },
          ],
        },
        8000,
      );
    };

    const apply = ({ full, upserts, removed }: Delta) => {
      const map = store.current;
      if (full) map.clear();
      for (const d of upserts) {
        const before = map.get(d.id);
        if (before && !full && before.status !== d.status) {
          if (d.status === "completed") {
            finished.push(d);
            clearTimeout(flushTimer);
            flushTimer = window.setTimeout(flushFinished, 800);
          }
          if (d.status === "error")
            toast(
              {
                kind: "error",
                text: `${d.file_name}: ${d.error}`,
                actions: d.resumable ? [{ label: "Update link", run: () => setRefreshFor(d) }] : undefined,
              },
              10000,
            );
        }
        map.set(d.id, d);
      }
      for (const id of removed) map.delete(id);
      setRev((r) => r + 1);
      if (full) {
        setLoaded(true);
        requestAnimationFrame(() => requestAnimationFrame(reveal));
      }
    };
    const unDelta = listen<Delta>("downloads-delta", (e) => apply(e.payload));
    const unClipboard = listen<string>("clipboard-url", (e) =>
      toast({ kind: "info", text: `Copied: ${e.payload}`, actions: [{ label: "Download", run: () => setAddUrl(e.payload) }] }, 9000),
    );
    const unCaptured = listen<{ id: string; source: string; waiting: boolean }>("browser-captured", (e) => {
      // one waiting for an answer has its own "New download" window
      if (!e.payload.waiting) {
        const d = store.current.get(e.payload.id);
        toast({ kind: "info", text: `From the browser: ${d?.file_name ?? "new download"}` }, 4000);
      }
      focusDownload(e.payload.id);
    });
    // the extension asked, but the app couldn't take it (the server refused it, the link expired…)
    const unKept = listen<{ name: string; reason: string }>("browser-kept", (e) =>
      toast({ kind: "info", text: `Left to the browser: ${e.payload.name}, ${e.payload.reason}` }, 8000),
    );
    unDelta.then(() => api.sync()).catch(fail);
    api.getSettings().then(setSettings).catch(fail);
    const revealAnyway = window.setTimeout(reveal, 1000);
    return () => {
      clearTimeout(flushTimer);
      clearTimeout(revealAnyway);
      unDelta.then((f) => f());
      unClipboard.then((f) => f());
      unCaptured.then((f) => f());
      unKept.then((f) => f());
    };
  }, [toast, fail, focusDownload, reveal]);

  const downloads = useMemo(() => [...store.current.values()], [rev]);

  // a newer version: checked a few seconds after the start and every few hours (unless turned off)
  const updates = useUpdates(settings?.check_updates ?? false);

  // until the extension first checks in, suggest setting it up, naming the browsers found here
  const suggestSetup = !!settings && settings.browser_integration && !settings.extension_seen_ms && !settings.setup_hint_dismissed && !extensionSeen;
  useEffect(() => {
    if (!suggestSetup) return;
    api.installedBrowsers().then(setBrowsers).catch(() => {});
    const check = () =>
      api
        .bridgeStatus()
        .then((b) => b.extension_seen_ms && setExtensionSeen(true))
        .catch(() => {});
    check();
    const timer = setInterval(check, 5000);
    return () => clearInterval(timer);
  }, [suggestSetup]);

  // throughput history for the sparkline, sampled once a second while something downloads and
  // until the line has run back to zero; an idle app doesn't redraw itself every second
  const totalSpeed = useRef(0);
  totalSpeed.current = downloads.reduce((s, d) => s + d.speed, 0);
  const sampling = downloads.some((d) => isWorking(d.status)) || speedHistory.some((v) => v > 0);
  useEffect(() => {
    if (!sampling) return;
    const t = setInterval(() => setSpeedHistory((h) => [...h.slice(1), totalSpeed.current]), 1000);
    return () => clearInterval(t);
  }, [sampling]);

  // theme
  useEffect(() => {
    if (!settings) return;
    const root = document.documentElement;
    if (settings.theme === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", settings.theme);
  }, [settings?.theme]);
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const dark = settings?.theme === "dark" || (settings?.theme !== "light" && systemDark);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return downloads
      .filter((d) => matches(d, filter))
      .filter((d) => !q || d.file_name.toLowerCase().includes(q) || d.url.toLowerCase().includes(q))
      .sort((a, b) => b.added_at - a.added_at);
  }, [downloads, filter, query]);

  const selectedDownloads = useMemo(() => [...selected].map((id) => store.current.get(id)).filter((d): d is Download => !!d), [selected, rev]);
  const ids = selectedDownloads.map((d) => d.id);
  const single = selectedDownloads.length === 1 ? selectedDownloads[0] : null;
  const canResume = selectedDownloads.some((d) => d.status === "paused" || d.status === "error");
  const canPause = selectedDownloads.some((d) => isActive(d.status) || isPending(d.status));
  const activeCount = downloads.filter((d) => isWorking(d.status)).length;

  const onSelect = (id: string, e: React.MouseEvent) => {
    if (e.shiftKey && anchor) {
      const order = visible.map((d) => d.id);
      const [a, b] = [order.indexOf(anchor), order.indexOf(id)].sort((x, y) => x - y);
      if (a >= 0) {
        setSelected(new Set(order.slice(a, b + 1)));
        return;
      }
    }
    if (e.ctrlKey || e.metaKey) {
      const next = new Set(selected);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      setSelected(next);
    } else {
      setSelected(new Set([id]));
    }
    setAnchor(id);
  };

  const activate = (d: Download) => {
    if (d.status === "completed") api.open(d.id).catch(fail);
    else if (d.status === "waiting") api.ask(d.id).catch(fail);
    else if (isActive(d.status) || isPending(d.status)) api.pause([d.id]);
    else api.resume([d.id]);
  };

  const saveSettings = (s: Settings) => {
    api.saveSettings(s).then(() => api.getSettings().then(setSettings)).catch(fail);
  };

  const toggleLimiter = () => {
    if (!settings) return;
    if (settings.speed_limit_kbps > 0) {
      try {
        localStorage.setItem(LIMIT_KEY, String(settings.speed_limit_kbps));
      } catch {
        /* storage unavailable */
      }
      saveSettings({ ...settings, speed_limit_kbps: 0 });
    } else {
      saveSettings({ ...settings, speed_limit_kbps: lastLimit() });
    }
  };

  const flipTheme = () => settings && saveSettings({ ...settings, theme: dark ? "light" : "dark" });

  // keyboard shortcuts (ctrl on Windows/Linux, ⌘ on macOS)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const typing = (e.target as HTMLElement).closest("input, textarea, select");
      if (addUrl !== null || showSettings || showSetup || showWhatsNew || confirmIds || refreshFor) return;
      const key = e.key.toLowerCase();
      if (mod && key === "n") {
        e.preventDefault();
        setAddUrl("");
      } else if (mod && key === "f") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (mod && key === ",") {
        e.preventDefault();
        setShowSettings(true);
      } else if (typing) {
        return;
      } else if (mod && key === "a") {
        e.preventDefault();
        setSelected(new Set(visible.map((d) => d.id)));
      } else if ((e.key === "Delete" || (e.metaKey && e.key === "Backspace")) && selected.size) {
        setConfirmIds([...selected]);
      } else if (e.key === "Enter" && single) {
        activate(single);
      } else if (e.key === " " && selected.size) {
        e.preventDefault();
        if (canPause) api.pause(ids);
        else if (canResume) api.resume(ids);
      } else if (e.key === "Escape") {
        setSelected(new Set());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener("click", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("blur", close);
    };
  }, [menu]);

  const allIds = downloads.map((d) => d.id);
  const limiterOn = (settings?.speed_limit_kbps ?? 0) > 0;

  return (
    <div className="app">
      <header className={`topbar ${isMac ? "mac" : ""} ${fullscreen ? "fullscreen" : ""}`} data-tauri-drag-region>
        <div className="brand" data-tauri-drag-region>
          <Logo />
          <span className="wordmark" data-tauri-drag-region>
            byterush
          </span>
          {version && <span className="brand-version">{version}</span>}
        </div>
        <div className="search">
          <Icon icon={Search01Icon} size={18} />
          <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search downloads" aria-label="Search downloads" />
          <kbd>{shortcut("f")}</kbd>
        </div>
        <div className="topbar-right">
          <UpdateChip updates={updates} onOpen={() => setShowWhatsNew(true)} />
          <button className={`chip ${limiterOn ? "on" : ""}`} onClick={toggleLimiter} title={limiterOn ? "Remove the speed cap" : "Turn on the speed cap"}>
            <Icon icon={DashboardSpeed01Icon} size={17} /> {limiterOn ? `Capped at ${settings?.speed_limit_kbps} KB/s` : "No speed cap"}
          </button>
          <button className="icon-btn" onClick={flipTheme} title={dark ? "Use the light theme" : "Use the dark theme"}>
            <Icon icon={dark ? Sun03Icon : Moon02Icon} size={19} />
          </button>
          <button className="icon-btn" onClick={() => setShowSettings(true)} title={`Settings (${shortcut(",")})`}>
            <Icon icon={Settings02Icon} size={19} />
          </button>
        </div>
      </header>

      <div className="body">
        <Sidebar downloads={downloads} filter={filter} onFilter={setFilter} speedHistory={speedHistory} speedLimitKbps={settings?.speed_limit_kbps ?? 0} />
        <main className="main">
          <section className="list-panel" aria-label="Download list">
            <div className="toolbar">
              <button className="btn primary" onClick={() => setAddUrl("")} title={`Add a download (${shortcut("n")})`}>
                <HugeiconsIcon icon={Add01Icon} size={17} strokeWidth={2.6} /> Add link
              </button>
              {/* a selection can hold both paused and running downloads: then both buttons show */}
              {canResume && (
                <button className="btn" onClick={() => api.resume(ids)} title="Resume (space)">
                  <Icon icon={PlayIcon} /> Resume
                </button>
              )}
              {(canPause || !canResume) && (
                <button className="btn" disabled={!canPause} onClick={() => api.pause(ids)} title="Pause (space)">
                  <Icon icon={PauseIcon} /> Pause
                </button>
              )}
              <button className="btn" disabled={!selected.size} onClick={() => setConfirmIds(ids)} title="Delete (del)">
                <Icon icon={Delete02Icon} /> Delete
              </button>
              <button className="icon-btn" disabled={!downloads.length} onClick={() => api.resume(allIds)} title="Resume all">
                <Icon icon={PlayCircleIcon} size={19} />
              </button>
              <button className="icon-btn" disabled={!downloads.length} onClick={() => api.pause(allIds)} title="Pause all">
                <Icon icon={PauseCircleIcon} size={19} />
              </button>
              <div className="spacer" />
              <div className="toolbar-stats">
                {visible.length} download{visible.length === 1 ? "" : "s"}
                {activeCount > 0 && `, ${activeCount} active`}
                {selected.size > 1 && `, ${selected.size} selected`}
              </div>
            </div>

            {suggestSetup && (
              <div className="setup-hint">
                <Icon icon={PuzzleIcon} size={20} />
                <span>
                  <b>Catch downloads from {browsers.length ? browserList(browsers) : "your browser"}.</b> Add the Byterush extension and
                  downloads you start there come here, with the browser's login.
                </span>
                <div className="spacer" />
                <button className="btn primary" onClick={() => setShowSetup(true)}>
                  Set up
                </button>
                <button className="btn ghost" onClick={() => settings && saveSettings({ ...settings, setup_hint_dismissed: true })} title="Don't suggest it again">
                  Not now
                </button>
              </div>
            )}

            <DownloadTable
              downloads={visible}
              loaded={loaded}
              selected={selected}
              onSelect={onSelect}
              onActivate={activate}
              onAdd={() => setAddUrl("")}
              onContextMenu={(d, e) => {
                e.preventDefault();
                if (!selected.has(d.id)) setSelected(new Set([d.id]));
                setMenu({ x: e.clientX, y: e.clientY, d });
              }}
            />
          </section>

          {single && showDetails && (
            <ErrorBoundary area="details" key={single.id}>
              <DetailsPanel row={single} onClose={() => setShowDetails(false)} />
            </ErrorBoundary>
          )}
          {single && !showDetails && (
            <button className="details-toggle" onClick={() => setShowDetails(true)}>
              Show details
            </button>
          )}
        </main>
      </div>

      {menu && (
        <div className="context-menu" style={{ left: Math.min(menu.x, window.innerWidth - 220), top: Math.min(menu.y, window.innerHeight - 220) }}>
          {menu.d.status === "completed" ? (
            <button onClick={() => api.open(menu.d.id).catch(fail)}>
              <Icon icon={LinkSquare02Icon} size={17} /> Open
            </button>
          ) : isActive(menu.d.status) || isPending(menu.d.status) ? (
            <button onClick={() => api.pause(ids)}>
              <Icon icon={PauseIcon} size={17} /> Pause
            </button>
          ) : (
            <button onClick={() => api.resume(ids)}>
              <Icon icon={PlayIcon} size={17} /> Resume
            </button>
          )}
          <button onClick={() => api.reveal(menu.d.id).catch(fail)}>
            <Icon icon={FolderOpenIcon} size={17} /> Show in folder
          </button>
          {menu.d.status !== "completed" && !isWorking(menu.d.status) && !isPending(menu.d.status) && (
            <button onClick={() => setRefreshFor(menu.d)}>
              <Icon icon={Link01Icon} size={17} /> Update link
            </button>
          )}
          <button
            onClick={() => {
              navigator.clipboard.writeText(menu.d.url);
              toast({ kind: "info", text: "Link copied" }, 2000);
            }}
          >
            <Icon icon={Copy01Icon} size={17} /> Copy link
          </button>
          <hr />
          <button className="danger" onClick={() => setConfirmIds(ids)}>
            <Icon icon={Delete02Icon} size={17} /> Delete
          </button>
        </div>
      )}

      {addUrl !== null && settings && (
        <AddDialog
          initialUrl={addUrl}
          settings={settings}
          onClose={() => setAddUrl(null)}
          onError={fail}
          onAdded={(ids) => ids[0] && focusDownload(ids[0])}
        />
      )}
      {showSettings && settings && (
        <SettingsDialog
          settings={settings}
          onSave={saveSettings}
          onClose={() => setShowSettings(false)}
          updates={updates}
          version={version}
          onWhatsNew={() => setShowWhatsNew(true)}
        />
      )}
      {showWhatsNew && updates.info && (
        <WhatsNew
          updates={updates}
          info={updates.info}
          activeCount={activeCount}
          resumeOnStartup={settings?.resume_on_startup ?? true}
          onClose={() => setShowWhatsNew(false)}
        />
      )}
      {showSetup && settings && (
        <ExtensionSetup
          settings={settings}
          onClose={() => {
            setShowSetup(false);
            api.getSettings().then(setSettings).catch(fail);
          }}
        />
      )}
      {refreshFor && (
        <RefreshDialog
          download={refreshFor}
          onClose={() => setRefreshFor(null)}
          onDone={() => toast({ kind: "info", text: `Link updated: ${refreshFor.file_name}` }, 3000)}
        />
      )}
      {confirmIds && (
        <ConfirmDelete
          count={confirmIds.length}
          onClose={() => setConfirmIds(null)}
          onConfirm={(deleteFiles) => {
            api.remove(confirmIds, deleteFiles).catch(fail);
            setSelected(new Set());
            setConfirmIds(null);
          }}
        />
      )}

      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            <span className="toast-mark" />
            <span className="toast-text">{sentence(t.text)}</span>
            {t.actions?.map((a) => (
              <button
                key={a.label}
                onClick={() => {
                  a.run();
                  dismiss(t.id);
                }}
              >
                {a.label}
              </button>
            ))}
            <button className="toast-close" onClick={() => dismiss(t.id)} title="Dismiss">
              <Icon icon={Cancel01Icon} size={15} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
