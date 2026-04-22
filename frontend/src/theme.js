import { createContext, useContext } from "react";

export const themes = {
  dark: {
    bg: "#0a0e17", bgSidebar: "#0d1117", bgCard: "#111827", bgInput: "#0d1117", bgStripe: "#0f1219",
    bgHover: "#1e293b", bgNavActive: "#1e293b",
    border: "#1e293b", borderHover: "#334155",
    text: "#cbd5e1", textHeading: "#e2e8f0", textMuted: "#94a3b8", textFaint: "#64748b", textGhost: "#334155",
    accent: "#818cf8", accentText: "#0f0f1a",
    successBg: "#0d2818", successFg: "#34d399", successBorder: "#166534",
    errorBg: "#2d1215", errorFg: "#f87171", errorBorder: "#7f1d1d",
    runningBg: "#1a1a2e", runningFg: "#818cf8", runningBorder: "#3730a3",
    statGreen: "#34d399", statYellow: "#fbbf24", statPink: "#f472b6", statBlue: "#38bdf8",
    btnSmallBg: "#1e293b", btnSmallBorder: "#334155",
    warnBg: "#1a1a2e", warnBorder: "#fbbf24", warnText: "#fbbf24",
    credBorder: "#f472b6", credText: "#f472b6",
    shadow: "none",
  },
  light: {
    bg: "#f8fafc", bgSidebar: "#ffffff", bgCard: "#ffffff", bgInput: "#f1f5f9", bgStripe: "#f8fafc",
    bgHover: "#e2e8f0", bgNavActive: "#eef2ff",
    border: "#e2e8f0", borderHover: "#cbd5e1",
    text: "#334155", textHeading: "#0f172a", textMuted: "#64748b", textFaint: "#94a3b8", textGhost: "#cbd5e1",
    accent: "#6366f1", accentText: "#ffffff",
    successBg: "#ecfdf5", successFg: "#059669", successBorder: "#a7f3d0",
    errorBg: "#fef2f2", errorFg: "#dc2626", errorBorder: "#fca5a5",
    runningBg: "#eef2ff", runningFg: "#6366f1", runningBorder: "#c7d2fe",
    statGreen: "#059669", statYellow: "#d97706", statPink: "#db2777", statBlue: "#0284c7",
    btnSmallBg: "#f1f5f9", btnSmallBorder: "#e2e8f0",
    warnBg: "#fffbeb", warnBorder: "#d97706", warnText: "#d97706",
    credBorder: "#db2777", credText: "#db2777",
    shadow: "0 1px 3px rgba(0,0,0,0.06)",
  },
};

export const ThemeCtx = createContext(themes.dark);
export const useTheme = () => useContext(ThemeCtx);

export const getStyles = (t) => ({
  card: { background: t.bgCard, borderRadius: 10, padding: "16px 18px", border: `1px solid ${t.border}`, boxShadow: t.shadow },
  sectionTitle: { fontSize: 13, fontWeight: 700, color: t.textFaint, textTransform: "uppercase", letterSpacing: "1.2px", margin: "0 0 12px" },
  btnPrimary: { background: t.accent, color: t.accentText, border: "none", borderRadius: 8, padding: "8px 18px", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 4 },
  btnSecondary: { background: "transparent", color: t.textMuted, border: `1px solid ${t.border}`, borderRadius: 8, padding: "8px 18px", fontSize: 13, fontWeight: 600, cursor: "pointer" },
  btnGhost: { background: "none", border: "none", color: t.textMuted, cursor: "pointer", display: "flex", alignItems: "center", fontSize: 13, padding: "4px 0" },
  btnSmall: { background: t.btnSmallBg, border: `1px solid ${t.btnSmallBorder}`, borderRadius: 6, color: t.textMuted, padding: "4px 10px", fontSize: 12, cursor: "pointer" },
  input: { background: t.bgInput, border: `1px solid ${t.border}`, borderRadius: 8, padding: "10px 14px", fontSize: 13, color: t.textHeading, width: "100%", boxSizing: "border-box", outline: "none" },
  fieldLabel: { display: "block", fontSize: 12, fontWeight: 600, color: t.textMuted, marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.5px" },
});

export const timeAgo = (iso) => {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
};
