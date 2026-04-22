import { useEffect, useState } from "react";
import { useTheme, getStyles, timeAgo } from "../theme.js";
import { Icons } from "../icons.jsx";
import { StatusBadge, HoverCard, ErrorBanner, EmptyState } from "../components/shared.jsx";
import { api } from "../api.js";

export default function DashboardView({ onNav, onSelectJob, onSelectRun }) {
  const t = useTheme();
  const st = getStyles(t);
  const [jobs, setJobs] = useState([]);
  const [runs, setRuns] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    Promise.all([api.jobs.list(), api.runs.list()])
      .then(([j, r]) => { setJobs(j); setRuns(r); })
      .catch(setError);
  }, []);

  const totalRuns = jobs.reduce((sum, j) => sum + (j.total_runs || 0), 0);
  const successRate = jobs.length === 0 ? 0 : Math.round(
    jobs.reduce((sum, j) => sum + (j.success_rate || 0), 0) / jobs.length
  );

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: t.textHeading }}>Dashboard</h2>
        <button onClick={() => onNav("job-edit", { job: null })} style={st.btnPrimary}>
          {Icons.plus}<span style={{ marginLeft: 6 }}>New Job</span>
        </button>
      </div>
      <ErrorBanner error={error} onDismiss={() => setError(null)} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16, marginBottom: 32 }}>
        {[
          { label: "Active Jobs", value: jobs.filter((j) => j.enabled).length, color: t.accent },
          { label: "Total Runs", value: totalRuns, color: t.statGreen },
          { label: "Success Rate", value: `${successRate}%`, color: t.statYellow },
          { label: "Jobs", value: jobs.length, color: t.statPink },
        ].map((x, i) => (
          <div key={i} style={{ ...st.card, borderLeft: `3px solid ${x.color}` }}>
            <div style={{ fontSize: 11, color: t.textMuted, textTransform: "uppercase", letterSpacing: "1px", fontWeight: 600, marginBottom: 6 }}>{x.label}</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: x.color, fontFamily: "'JetBrains Mono', monospace" }}>{x.value}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
        <div>
          <h3 style={st.sectionTitle}>Jobs</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {jobs.length === 0 ? <EmptyState>No jobs yet — create one to get started.</EmptyState> :
              jobs.map((j) => (
                <HoverCard key={j.id} onClick={() => onSelectJob(j)} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontWeight: 600, color: t.textHeading, fontSize: 14, marginBottom: 4 }}>{j.name}</div>
                    <div style={{ fontSize: 12, color: t.textFaint, fontFamily: "'JetBrains Mono', monospace" }}>{j.schedule_label || "Manual"}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    {!j.enabled && <span style={{ fontSize: 11, color: t.textFaint, fontStyle: "italic" }}>paused</span>}
                    {j.last_run && <StatusBadge status={j.last_run.status} />}
                  </div>
                </HoverCard>
              ))}
          </div>
        </div>
        <div>
          <h3 style={st.sectionTitle}>Recent Runs</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {runs.length === 0 ? <EmptyState>No runs yet.</EmptyState> :
              runs.slice(0, 8).map((r) => (
                <HoverCard key={r.id} onClick={() => onSelectRun(r)} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontWeight: 600, color: t.textHeading, fontSize: 13 }}>{r.job_name}</div>
                    <div style={{ fontSize: 12, color: t.textFaint, marginTop: 2 }}>
                      {timeAgo(r.started_at)} · {r.step_count} steps{r.duration_ms != null ? ` · ${(r.duration_ms / 1000).toFixed(1)}s` : ""}
                    </div>
                  </div>
                  <StatusBadge status={r.status} />
                </HoverCard>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
}
