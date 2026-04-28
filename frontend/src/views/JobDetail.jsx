import { useEffect, useState } from "react";
import { useTheme, getStyles, timeAgo } from "../theme.js";
import { Icons } from "../icons.jsx";
import { StatusBadge, HoverCard, ErrorBanner, EmptyState } from "../components/shared.jsx";
import { api } from "../api.js";

export default function JobDetailView({ job: initialJob, onBack, onNav }) {
  const t = useTheme();
  const st = getStyles(t);
  const [job, setJob] = useState(initialJob);
  const [runs, setRuns] = useState([]);
  const [credential, setCredential] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!initialJob?.id) return;
    api.jobs.get(initialJob.id).then(setJob).catch(setError);
    api.runs.list(initialJob.id).then(setRuns).catch(setError);
  }, [initialJob?.id]);

  useEffect(() => {
    if (!job?.credential_id) return;
    api.credentials.list().then((cs) => setCredential(cs.find((c) => c.id === job.credential_id)));
  }, [job?.credential_id]);

  const runNow = async () => {
    try {
      const { run_id } = await api.jobs.runNow(job.id);
      onNav("run-detail", { run: { id: run_id, job_name: job.name }, job });
    } catch (err) { setError(err); }
  };

  if (!job) return <div>Loading...</div>;

  return (
    <div>
      <button onClick={onBack} style={st.btnGhost}>{Icons.back}<span style={{ marginLeft: 6 }}>Back</span></button>
      <ErrorBanner error={error} onDismiss={() => setError(null)} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 16, marginBottom: 28 }}>
        <div>
          <h2 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 700, color: t.textHeading }}>{job.name}</h2>
          <div style={{ fontSize: 13, color: t.textMuted, marginBottom: 4 }}>{job.goal}</div>
          <div style={{ fontSize: 12, color: t.textFaint, fontFamily: "'JetBrains Mono', monospace" }}>{job.start_url}</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={st.btnPrimary} onClick={runNow}>{Icons.play}<span style={{ marginLeft: 6 }}>Run Now</span></button>
          <button style={st.btnSecondary} onClick={() => onNav("job-edit", { job })}>Edit</button>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 16, marginBottom: 28 }}>
        {[
          { label: "Schedule", value: job.schedule_label || "Manual" },
          { label: "Total Runs", value: job.total_runs },
          { label: "Success Rate", value: `${job.success_rate}%` },
          { label: "Status", value: job.enabled ? "Active" : "Paused" },
          { label: "Total Cost", value: job.total_cost_usd != null ? `$${job.total_cost_usd.toFixed(4)}` : "—" },
        ].map((x, i) => (
          <div key={i} style={st.card}>
            <div style={{ fontSize: 11, color: t.textFaint, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 4 }}>{x.label}</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: t.textHeading }}>{x.value}</div>
          </div>
        ))}
      </div>
      {credential && (
        <div style={{ ...st.card, marginBottom: 24, borderLeft: `3px solid ${t.credBorder}` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: t.credText, fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
            {Icons.key} Linked Credential
          </div>
          <div style={{ fontSize: 13, color: t.textMuted }}>{credential.name} — {credential.username}</div>
        </div>
      )}
      <h3 style={st.sectionTitle}>Recent Runs</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {runs.length === 0 ? <EmptyState>No runs yet</EmptyState> :
          runs.slice(0, 10).map((r) => (
            <HoverCard key={r.id} onClick={() => onNav("run-detail", { run: r, job })} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 13, color: t.textMuted }}>
                {timeAgo(r.started_at)} · {r.step_count} steps{r.duration_ms != null ? ` · ${(r.duration_ms / 1000).toFixed(1)}s` : ""}{r.cost_usd != null ? ` · $${r.cost_usd.toFixed(4)}` : ""}
              </div>
              <StatusBadge status={r.status} />
            </HoverCard>
          ))}
      </div>
    </div>
  );
}
