import { useState } from "react";
import { ThemeCtx, themes } from "./theme.js";
import { Icons } from "./icons.jsx";
import { ThemeToggle } from "./components/shared.jsx";
import DashboardView from "./views/Dashboard.jsx";
import JobsView from "./views/Jobs.jsx";
import JobDetailView from "./views/JobDetail.jsx";
import JobEditView from "./views/JobEdit.jsx";
import RunDetailView from "./views/RunDetail.jsx";
import CredentialsView from "./views/Credentials.jsx";
import SettingsView from "./views/Settings.jsx";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: Icons.dashboard },
  { id: "jobs", label: "Jobs", icon: Icons.jobs },
  { id: "credentials", label: "Vault", icon: Icons.key },
  { id: "settings", label: "Settings", icon: Icons.gear },
];

export default function App() {
  const [view, setView] = useState("dashboard");
  const [viewData, setViewData] = useState({});
  const [mode, setMode] = useState("dark");

  const t = themes[mode];
  const nav = (v, data = {}) => { setView(v); setViewData(data); };
  const activeNav =
    view === "job-detail" || view === "job-edit" ? "jobs" :
    view === "run-detail" ? "dashboard" : view;

  return (
    <ThemeCtx.Provider value={t}>
      <div style={{ display: "flex", height: "100vh", background: t.bg, color: t.text, fontFamily: "'DM Sans', -apple-system, sans-serif", overflow: "hidden", transition: "background 0.3s, color 0.3s" }}>
        <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet" />

        <div style={{ width: 220, background: t.bgSidebar, borderRight: `1px solid ${t.border}`, display: "flex", flexDirection: "column", flexShrink: 0, transition: "background 0.3s" }}>
          <div style={{ padding: "20px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", borderBottom: `1px solid ${t.border}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ color: t.accent }}>{Icons.sprocket}</span>
              <span style={{ fontSize: 18, fontWeight: 800, color: t.textHeading, letterSpacing: "-0.5px" }}>Sprocket</span>
            </div>
            <ThemeToggle mode={mode} setMode={setMode} compact />
          </div>
          <div style={{ padding: "12px 10px", flex: 1 }}>
            {NAV_ITEMS.map((n) => (
              <button
                key={n.id}
                onClick={() => nav(n.id)}
                style={{
                  display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "10px 12px", border: "none",
                  borderRadius: 8, cursor: "pointer", fontSize: 13, fontWeight: 600, marginBottom: 2, transition: "all 0.15s",
                  background: activeNav === n.id ? t.bgNavActive : "transparent",
                  color: activeNav === n.id ? t.accent : t.textFaint,
                }}
              >
                {n.icon}{n.label}
              </button>
            ))}
          </div>
          <div style={{ padding: "14px 18px", borderTop: `1px solid ${t.border}`, fontSize: 11, color: t.textGhost, fontFamily: "'JetBrains Mono', monospace" }}>
            v0.1.0 · POC
          </div>
        </div>

        <div style={{ flex: 1, overflow: "auto", padding: "28px 36px" }}>
          {view === "dashboard" && <DashboardView onNav={nav} onSelectJob={(j) => nav("job-detail", { job: j })} onSelectRun={(r) => nav("run-detail", { run: r })} />}
          {view === "jobs" && <JobsView onNav={nav} onSelectJob={(j) => nav("job-detail", { job: j })} />}
          {view === "job-detail" && <JobDetailView job={viewData.job} onBack={() => nav("jobs")} onNav={nav} />}
          {view === "job-edit" && <JobEditView job={viewData.job} onBack={() => viewData.job ? nav("job-detail", viewData) : nav("jobs")} onNav={nav} />}
          {view === "run-detail" && <RunDetailView run={viewData.run} job={viewData.job} onBack={() => viewData.job ? nav("job-detail", { job: viewData.job }) : nav("dashboard")} />}
          {view === "credentials" && <CredentialsView />}
          {view === "settings" && <SettingsView mode={mode} setMode={setMode} />}
        </div>
      </div>
    </ThemeCtx.Provider>
  );
}
