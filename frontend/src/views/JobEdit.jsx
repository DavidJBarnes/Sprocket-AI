import { useEffect, useState } from "react";
import { useTheme, getStyles } from "../theme.js";
import { Icons } from "../icons.jsx";
import { Field, ErrorBanner } from "../components/shared.jsx";
import { api } from "../api.js";

const SCHEDULE_PRESETS = {
  manual: { cron: "", label: "" },
  hourly: { cron: "0 * * * *", label: "Every hour" },
  "4hourly": { cron: "0 */4 * * *", label: "Every 4 hours" },
  daily: { cron: "0 8 * * *", label: "Daily at 8:00 AM" },
  weekly: { cron: "0 8 * * 1", label: "Mondays at 8:00 AM" },
  monthly: { cron: "0 6 1 * *", label: "1st of every month, 6:00 AM" },
  custom: { cron: "", label: "" },
};

export default function JobEditView({ job, onBack, onNav }) {
  const t = useTheme();
  const st = getStyles(t);
  const isNew = !job;

  const [form, setForm] = useState({
    name: job?.name || "",
    goal: job?.goal || "",
    start_url: job?.start_url || "",
    schedule: job?.schedule || "",
    schedule_label: job?.schedule_label || "",
    enabled: job?.enabled ?? true,
    credential_id: job?.credential_id ?? null,
  });
  const [preset, setPreset] = useState(job?.schedule ? "custom" : "manual");
  const [credentials, setCredentials] = useState([]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { api.credentials.list().then(setCredentials).catch(setError); }, []);

  const setField = (key, val) => setForm((f) => ({ ...f, [key]: val }));

  const onPresetChange = (p) => {
    setPreset(p);
    if (p !== "custom") {
      setField("schedule", SCHEDULE_PRESETS[p].cron);
      setField("schedule_label", SCHEDULE_PRESETS[p].label);
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = { ...form, credential_id: form.credential_id || null };
      const saved = isNew ? await api.jobs.create(payload) : await api.jobs.update(job.id, payload);
      onNav("job-detail", { job: saved });
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const testRun = async () => {
    if (isNew) {
      setError(new Error("Save the job first, then use Run Now."));
      return;
    }
    try {
      const { run_id } = await api.jobs.runNow(job.id);
      onNav("run-detail", { run: { id: run_id, job_name: job.name }, job });
    } catch (err) { setError(err); }
  };

  const remove = async () => {
    if (!confirm(`Delete job "${job.name}"?`)) return;
    try {
      await api.jobs.delete(job.id);
      onNav("jobs");
    } catch (err) { setError(err); }
  };

  return (
    <div>
      <button onClick={onBack} style={st.btnGhost}>{Icons.back}<span style={{ marginLeft: 6 }}>Back</span></button>
      <h2 style={{ margin: "16px 0 24px", fontSize: 20, fontWeight: 700, color: t.textHeading }}>
        {isNew ? "New Job" : `Edit: ${job.name}`}
      </h2>
      <ErrorBanner error={error} onDismiss={() => setError(null)} />
      <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 640 }}>
        <Field label="Job Name" placeholder="e.g. Bank Statement Download" value={form.name} onChange={(v) => setField("name", v)} />
        <Field label="Goal" placeholder="Describe what Sprocket should do in natural language..." value={form.goal} onChange={(v) => setField("goal", v)} multiline />
        <Field label="Start URL" placeholder="https://..." value={form.start_url} onChange={(v) => setField("start_url", v)} mono />
        <div>
          <label style={st.fieldLabel}>Schedule</label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 12 }}>
            <select style={st.input} value={preset} onChange={(e) => onPresetChange(e.target.value)}>
              <option value="manual">Manual (no schedule)</option>
              <option value="hourly">Every hour</option>
              <option value="4hourly">Every 4 hours</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="custom">Custom cron</option>
            </select>
            <input
              style={{ ...st.input, fontFamily: "'JetBrains Mono', monospace" }}
              placeholder="0 8 * * *"
              value={form.schedule ?? ""}
              onChange={(e) => setField("schedule", e.target.value)}
            />
          </div>
          <input
            style={{ ...st.input, marginTop: 8 }}
            placeholder="Human-readable schedule label (optional)"
            value={form.schedule_label ?? ""}
            onChange={(e) => setField("schedule_label", e.target.value)}
          />
        </div>
        <div>
          <label style={st.fieldLabel}>Credential (optional)</label>
          <select
            style={st.input}
            value={form.credential_id ?? ""}
            onChange={(e) => setField("credential_id", e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">None — no login required</option>
            {credentials.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.username})</option>)}
          </select>
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, color: t.textMuted, fontSize: 13 }}>
          <input type="checkbox" checked={form.enabled} onChange={(e) => setField("enabled", e.target.checked)} />
          Enabled (run on schedule)
        </label>
        <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
          <button style={st.btnPrimary} onClick={save} disabled={saving}>
            {saving ? "Saving..." : (isNew ? "Create Job" : "Save Changes")}
          </button>
          <button style={st.btnSecondary} onClick={testRun}>Test Run</button>
          {!isNew && (
            <button style={{ ...st.btnGhost, color: t.errorFg, marginLeft: "auto" }} onClick={remove}>
              {Icons.trash}<span style={{ marginLeft: 6 }}>Delete</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
