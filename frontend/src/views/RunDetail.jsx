import { useEffect, useRef, useState } from "react";
import { useTheme, getStyles, timeAgo } from "../theme.js";
import { Icons } from "../icons.jsx";
import { StatusBadge, ErrorBanner } from "../components/shared.jsx";
import { api } from "../api.js";

const ACTION_STYLES = (t) => ({
  navigate:   { bg: `${t.statBlue}22`,   color: t.statBlue,   border: `${t.statBlue}55`   },
  click:      { bg: `${t.accent}22`,     color: t.accent,     border: `${t.accent}55`     },
  type:       { bg: `${t.statYellow}22`, color: t.statYellow, border: `${t.statYellow}55` },
  extract:    { bg: `${t.statPink}22`,   color: t.statPink,   border: `${t.statPink}55`   },
  done:       { bg: t.successBg,         color: t.statGreen,  border: t.successBorder      },
  fail:       { bg: t.errorBg,           color: t.errorFg,    border: t.errorBorder        },
  error:      { bg: t.errorBg,           color: t.errorFg,    border: t.errorBorder        },
  wait:       { bg: t.bgStripe,          color: t.textFaint,  border: t.border             },
  screenshot: { bg: t.bgStripe,          color: t.textFaint,  border: t.border             },
});

function ActionBadge({ action, t }) {
  const s = (ACTION_STYLES(t)[action]) || { bg: t.bgStripe, color: t.textMuted, border: t.border };
  return (
    <span style={{
      display: "inline-block",
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      borderRadius: 4, padding: "2px 7px",
      fontSize: 10, fontWeight: 700,
      fontFamily: "'JetBrains Mono', monospace",
      textTransform: "uppercase", letterSpacing: "0.5px",
      whiteSpace: "nowrap",
    }}>
      {action}
    </span>
  );
}

function fmtCost(c) {
  if (c == null) return null;
  if (c < 0.001) return `$${c.toFixed(5)}`;
  if (c < 0.01)  return `$${c.toFixed(4)}`;
  return `$${c.toFixed(3)}`;
}

function fmtTokens(inp, out) {
  if (inp == null && out == null) return null;
  const total = (inp || 0) + (out || 0);
  return `${total.toLocaleString()} tok (${(inp||0).toLocaleString()} in / ${(out||0).toLocaleString()} out)`;
}

export default function RunDetailView({ run: initialRun, job, onBack }) {
  const t = useTheme();
  const st = getStyles(t);
  const [run, setRun] = useState(null);
  const [steps, setSteps] = useState([]);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [viewingShot, setViewingShot] = useState(null);
  const [stopping, setStopping] = useState(false);
  const stepsEndRef = useRef(null);

  const stopRun = async () => {
    setStopping(true);
    try { await api.runs.cancel(initialRun.id); } catch (e) { setError(e); }
    finally { setStopping(false); }
  };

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
      onStatus: (s) => {
        setStatus(s.status);
        // Refresh to get token data once complete
        if (s.status === "success" || s.status === "error") {
          api.runs.get(initialRun.id).then(setRun).catch(() => {});
        }
      },
      onError: () => {},
    });
    return () => close();
  }, [initialRun?.id]);

  useEffect(() => {
    stepsEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [steps.length]);

  const displayStatus = status || run?.status || "running";
  const tokenStr = fmtTokens(run?.input_tokens, run?.output_tokens);
  const costStr = fmtCost(run?.cost_usd);

  return (
    <div>
      <button onClick={onBack} style={st.btnGhost}>{Icons.back}<span style={{ marginLeft: 6 }}>Back</span></button>
      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginTop: 16, marginBottom: 24 }}>
        <div>
          <h2 style={{ margin: "0 0 6px", fontSize: 20, fontWeight: 700, color: t.textHeading }}>Run #{initialRun?.id}</h2>
          <div style={{ fontSize: 13, color: t.textMuted, display: "flex", flexWrap: "wrap", gap: "0 12px" }}>
            <span>{run?.job_name || job?.name || initialRun?.job_name}</span>
            {run?.started_at && <span>{timeAgo(run.started_at)}</span>}
            {run?.duration_ms != null && <span>{(run.duration_ms / 1000).toFixed(1)}s</span>}
            {tokenStr && <span style={{ color: t.statBlue }}>{tokenStr}</span>}
            {costStr && <span style={{ color: t.statYellow, fontWeight: 600 }}>{costStr}</span>}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {displayStatus === "running" && (
            <button
              onClick={stopRun}
              disabled={stopping}
              style={{ ...st.btnSecondary, color: t.errorFg, borderColor: t.errorFg, opacity: stopping ? 0.5 : 1 }}
            >
              {stopping ? "Stopping…" : "Stop"}
            </button>
          )}
          <StatusBadge status={displayStatus} />
        </div>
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

      {/* Header row */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "28px 72px 100px minmax(0,1fr) 160px 28px",
        gap: 12, padding: "4px 12px 8px",
        borderBottom: `1px solid ${t.border}`, marginBottom: 4,
      }}>
        {["#", "Time", "Action", "Detail", "Result", ""].map((h, i) => (
          <span key={i} style={{ fontSize: 10, fontWeight: 700, color: t.textFaint, textTransform: "uppercase", letterSpacing: "0.8px" }}>{h}</span>
        ))}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {steps.map((step, i) => (
          <div key={step.step_no} style={{
            display: "grid",
            gridTemplateColumns: "28px 72px 100px minmax(0,1fr) 160px 28px",
            alignItems: "center", padding: "8px 12px",
            background: i % 2 === 0 ? t.bgStripe : "transparent",
            borderRadius: 6, gap: 12,
          }}>
            <span style={{ color: t.textGhost, fontFamily: "'JetBrains Mono', monospace", fontSize: 10, textAlign: "right" }}>
              {step.step_no}
            </span>
            <span style={{ color: t.textFaint, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
              {step.ts
                ? new Date(step.ts).toLocaleTimeString([], { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" })
                : "—"}
            </span>
            <div><ActionBadge action={step.action} t={t} /></div>
            <span
              title={step.detail}
              style={{ color: t.text, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {step.detail}
            </span>
            <span
              title={step.result}
              style={{ color: t.textMuted, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              {step.result}
            </span>
            <span>
              {step.screenshot_path && (
                <button
                  onClick={() => setViewingShot({ runId: initialRun.id, stepNo: step.step_no })}
                  style={{ background: "none", border: "none", cursor: "pointer", color: t.textMuted, padding: 2 }}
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
          <div style={{ padding: "10px 12px", fontSize: 12, color: t.textFaint, display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ display: "inline-block", width: 6, height: 6, borderRadius: "50%", background: t.accent, opacity: 0.8 }} />
            agent is thinking…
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
