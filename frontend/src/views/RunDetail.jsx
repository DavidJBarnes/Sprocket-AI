import { useEffect, useRef, useState } from "react";
import { useTheme, getStyles, timeAgo } from "../theme.js";
import { Icons } from "../icons.jsx";
import { StatusBadge, ErrorBanner } from "../components/shared.jsx";
import { api } from "../api.js";

export default function RunDetailView({ run: initialRun, job, onBack }) {
  const t = useTheme();
  const st = getStyles(t);
  const [run, setRun] = useState(null);
  const [steps, setSteps] = useState([]);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [viewingShot, setViewingShot] = useState(null);
  const stepsEndRef = useRef(null);

  useEffect(() => {
    if (!initialRun?.id) return;
    api.runs.get(initialRun.id).then((r) => {
      setRun(r);
      setSteps(r.steps || []);
      setStatus(r.status);
    }).catch(setError);

    const close = api.runs.events(initialRun.id, {
      onStep: (s) => setSteps((prev) => {
        if (prev.some((p) => p.step_no === s.step_no)) return prev;
        return [...prev, s];
      }),
      onStatus: (s) => setStatus(s.status),
      onError: () => {},
    });
    return () => close();
  }, [initialRun?.id]);

  useEffect(() => {
    stepsEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [steps.length]);

  const actionColor = (a) => ({
    done: t.statGreen, click: t.accent, type: t.statYellow,
    navigate: t.statBlue, wait: t.textMuted, error: t.errorFg,
    extract: t.statPink, screenshot: t.textMuted,
  }[a] || t.textMuted);

  const displayStatus = status || run?.status || "running";

  return (
    <div>
      <button onClick={onBack} style={st.btnGhost}>{Icons.back}<span style={{ marginLeft: 6 }}>Back</span></button>
      <ErrorBanner error={error} onDismiss={() => setError(null)} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 16, marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 700, color: t.textHeading }}>Run #{initialRun?.id}</h2>
          <div style={{ fontSize: 13, color: t.textMuted }}>
            {run?.job_name || job?.name || initialRun?.job_name}
            {run?.started_at && ` · ${timeAgo(run.started_at)}`}
            {run?.duration_ms != null && ` · ${(run.duration_ms / 1000).toFixed(1)}s`}
          </div>
        </div>
        <StatusBadge status={displayStatus} />
      </div>
      {run?.error && (
        <div style={{ ...st.card, borderLeft: `3px solid ${t.errorFg}`, marginBottom: 16, color: t.errorFg, fontSize: 13 }}>
          {run.error}
        </div>
      )}
      {run?.result && (
        <div style={{ ...st.card, marginBottom: 16 }}>
          <div style={{ fontSize: 11, color: t.textFaint, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: 8 }}>Result</div>
          <pre style={{ margin: 0, fontSize: 12, color: t.text, whiteSpace: "pre-wrap", fontFamily: "'JetBrains Mono', monospace" }}>
            {JSON.stringify(run.result, null, 2)}
          </pre>
        </div>
      )}
      <h3 style={st.sectionTitle}>Step-by-Step Log</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {steps.map((step, i) => (
          <div key={step.step_no} style={{
            display: "grid", gridTemplateColumns: "40px 90px 1fr 200px 50px",
            alignItems: "center", padding: "10px 14px",
            background: i % 2 === 0 ? t.bgStripe : "transparent",
            borderRadius: 6, fontSize: 13, gap: 8,
          }}>
            <span style={{ color: t.textFaint, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
              {step.ts ? new Date(step.ts).toLocaleTimeString([], { hour12: false }) : "—"}
            </span>
            <span style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, fontWeight: 600, color: actionColor(step.action) }}>
              {step.action}
            </span>
            <span style={{ color: t.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{step.detail}</span>
            <span style={{ color: t.textFaint, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {step.result}
            </span>
            <span style={{ color: t.textGhost, textAlign: "right" }}>
              {step.screenshot_path && (
                <button
                  onClick={() => setViewingShot({ runId: initialRun.id, stepNo: step.step_no })}
                  style={{ background: "none", border: "none", cursor: "pointer", color: t.textMuted, padding: 4 }}
                  title="View screenshot"
                >
                  {Icons.eye}
                </button>
              )}
            </span>
          </div>
        ))}
        <div ref={stepsEndRef} />
        {displayStatus === "running" && (
          <div style={{ padding: "10px 14px", fontSize: 12, color: t.textFaint, fontStyle: "italic" }}>
            agent is thinking...
          </div>
        )}
      </div>
      {viewingShot && (
        <div onClick={() => setViewingShot(null)} style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", display: "flex",
          alignItems: "center", justifyContent: "center", zIndex: 50, cursor: "pointer",
        }}>
          <img
            src={api.runs.screenshotUrl(viewingShot.runId, viewingShot.stepNo)}
            alt={`Step ${viewingShot.stepNo}`}
            style={{ maxWidth: "92vw", maxHeight: "92vh", borderRadius: 8, boxShadow: "0 4px 24px rgba(0,0,0,0.4)" }}
          />
        </div>
      )}
    </div>
  );
}
