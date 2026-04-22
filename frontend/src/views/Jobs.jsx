import { useEffect, useState } from "react";
import { useTheme, getStyles } from "../theme.js";
import { Icons } from "../icons.jsx";
import { StatusBadge, HoverCard, ErrorBanner, EmptyState } from "../components/shared.jsx";
import { api } from "../api.js";

export default function JobsView({ onNav, onSelectJob }) {
  const t = useTheme();
  const st = getStyles(t);
  const [jobs, setJobs] = useState([]);
  const [error, setError] = useState(null);

  const load = () => api.jobs.list().then(setJobs).catch(setError);
  useEffect(() => { load(); }, []);

  const runNow = async (j, e) => {
    e.stopPropagation();
    try {
      const { run_id } = await api.jobs.runNow(j.id);
      onNav("run-detail", { run: { id: run_id, job_name: j.name }, job: j });
    } catch (err) { setError(err); }
  };

  const toggleEnabled = async (j, e) => {
    e.stopPropagation();
    try {
      await api.jobs.update(j.id, { enabled: !j.enabled });
      load();
    } catch (err) { setError(err); }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: t.textHeading }}>Jobs</h2>
        <button onClick={() => onNav("job-edit", { job: null })} style={st.btnPrimary}>
          {Icons.plus}<span style={{ marginLeft: 6 }}>New Job</span>
        </button>
      </div>
      <ErrorBanner error={error} onDismiss={() => setError(null)} />
      {jobs.length === 0 ? <EmptyState>No jobs yet — create one to get started.</EmptyState> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {jobs.map((j) => (
            <HoverCard key={j.id} onClick={() => onSelectJob(j)} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 120px 100px", alignItems: "center", gap: 16 }}>
              <div>
                <div style={{ fontWeight: 600, color: t.textHeading, fontSize: 14, marginBottom: 2 }}>{j.name}</div>
                <div style={{ fontSize: 12, color: t.textFaint, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{j.goal}</div>
              </div>
              <div style={{ fontSize: 12, color: t.textMuted, fontFamily: "'JetBrains Mono', monospace" }}>{j.schedule_label || "Manual"}</div>
              <div style={{ fontSize: 12, color: t.textMuted }}>{j.total_runs} runs · {j.success_rate}%</div>
              <div>{j.last_run && <StatusBadge status={j.last_run.status} />}</div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button onClick={(e) => runNow(j, e)} style={st.btnSmall} title="Run now">{Icons.play}</button>
                <button onClick={(e) => toggleEnabled(j, e)} style={{ ...st.btnSmall, color: j.enabled ? t.successFg : t.textFaint }} title={j.enabled ? "Pause" : "Enable"}>
                  {j.enabled ? Icons.check : Icons.x}
                </button>
              </div>
            </HoverCard>
          ))}
        </div>
      )}
    </div>
  );
}
