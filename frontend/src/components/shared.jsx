import { useTheme, getStyles } from "../theme.js";
import { Icons } from "../icons.jsx";

export const StatusBadge = ({ status }) => {
  const t = useTheme();
  const colors = {
    success: { bg: t.successBg, fg: t.successFg, border: t.successBorder },
    error: { bg: t.errorBg, fg: t.errorFg, border: t.errorBorder },
    running: { bg: t.runningBg, fg: t.runningFg, border: t.runningBorder },
    pending: { bg: t.runningBg, fg: t.runningFg, border: t.runningBorder },
  };
  const c = colors[status] || colors.error;
  const icon = status === "success" ? Icons.check : status === "error" ? Icons.x : Icons.clock;
  return (
    <span style={{ background: c.bg, color: c.fg, border: `1px solid ${c.border}`, padding: "2px 10px", borderRadius: "9999px", fontSize: "11px", fontWeight: 600, letterSpacing: "0.5px", textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace", display: "inline-flex", alignItems: "center", gap: 4 }}>
      {icon} {status}
    </span>
  );
};

export const HoverCard = ({ children, onClick, style = {} }) => {
  const t = useTheme();
  const st = getStyles(t);
  return (
    <div
      onClick={onClick}
      style={{ ...st.card, cursor: onClick ? "pointer" : "default", transition: "border-color 0.15s", ...style }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = t.borderHover; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = t.border; }}
    >
      {children}
    </div>
  );
};

export const Field = ({ label, placeholder, value, onChange, multiline, mono, type, disabled }) => {
  const t = useTheme();
  const st = getStyles(t);
  const common = {
    ...st.input,
    fontFamily: mono ? "'JetBrains Mono', monospace" : "inherit",
    opacity: disabled ? 0.6 : 1,
  };
  return (
    <div>
      {label && <label style={st.fieldLabel}>{label}</label>}
      {multiline ? (
        <textarea
          style={{ ...common, minHeight: 80, resize: "vertical" }}
          placeholder={placeholder}
          value={value ?? ""}
          onChange={(e) => onChange?.(e.target.value)}
          disabled={disabled}
        />
      ) : (
        <input
          style={common}
          type={type || "text"}
          placeholder={placeholder}
          value={value ?? ""}
          onChange={(e) => onChange?.(e.target.value)}
          disabled={disabled}
        />
      )}
    </div>
  );
};

export const ThemeToggle = ({ mode, setMode, compact }) => {
  const t = useTheme();
  if (compact) {
    return (
      <button
        onClick={() => setMode(mode === "dark" ? "light" : "dark")}
        style={{ background: "none", border: "none", color: t.textFaint, cursor: "pointer", padding: 6, borderRadius: 6, display: "flex", alignItems: "center" }}
        title={mode === "dark" ? "Switch to light" : "Switch to dark"}
      >
        {mode === "dark" ? Icons.sun : Icons.moon}
      </button>
    );
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <span style={{ fontSize: 13, color: t.textMuted }}>Theme</span>
      <div style={{ display: "flex", background: t.bgInput, borderRadius: 8, border: `1px solid ${t.border}`, overflow: "hidden" }}>
        {["light", "dark"].map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            style={{
              padding: "8px 20px", border: "none", cursor: "pointer", fontSize: 13, fontWeight: 600,
              display: "flex", alignItems: "center", gap: 6,
              background: mode === m ? t.accent : "transparent",
              color: mode === m ? t.accentText : t.textMuted,
              transition: "all 0.15s",
            }}
          >
            {m === "light" ? Icons.sun : Icons.moon}
            {m.charAt(0).toUpperCase() + m.slice(1)}
          </button>
        ))}
      </div>
    </div>
  );
};

export const EmptyState = ({ children }) => {
  const t = useTheme();
  return <div style={{ color: t.textFaint, fontSize: 13, padding: 16, textAlign: "center" }}>{children}</div>;
};

export const ErrorBanner = ({ error, onDismiss }) => {
  const t = useTheme();
  if (!error) return null;
  return (
    <div style={{
      background: t.errorBg, color: t.errorFg, border: `1px solid ${t.errorBorder}`,
      padding: "10px 14px", borderRadius: 8, fontSize: 13, marginBottom: 16,
      display: "flex", justifyContent: "space-between", alignItems: "center",
    }}>
      <span>{String(error.message || error)}</span>
      {onDismiss && (
        <button onClick={onDismiss} style={{ background: "none", border: "none", color: t.errorFg, cursor: "pointer" }}>✕</button>
      )}
    </div>
  );
};
