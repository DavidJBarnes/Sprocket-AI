import { useEffect, useState } from "react";
import { useTheme, getStyles } from "../theme.js";
import { Field, ThemeToggle, ErrorBanner } from "../components/shared.jsx";
import { api } from "../api.js";

export default function SettingsView({ mode, setMode }) {
  const t = useTheme();
  const st = getStyles(t);
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => { api.settings.get().then(setSettings).catch(setError); }, []);

  return (
    <div>
      <h2 style={{ margin: "0 0 28px", fontSize: 20, fontWeight: 700, color: t.textHeading }}>Settings</h2>
      <ErrorBanner error={error} onDismiss={() => setError(null)} />
      <div style={{ maxWidth: 560, display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={st.card}>
          <h3 style={{ margin: "0 0 16px", fontSize: 15, color: t.textHeading }}>Appearance</h3>
          <ThemeToggle mode={mode} setMode={setMode} />
        </div>
        <div style={st.card}>
          <h3 style={{ margin: "0 0 16px", fontSize: 15, color: t.textHeading }}>Agent Configuration</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Field label="Claude Model" value={settings?.agent_model || ""} mono disabled />
            <Field label="Max Steps per Run" value={settings?.agent_max_steps?.toString() || ""} disabled />
            <Field label="Viewport" value={settings?.viewport || ""} mono disabled />
          </div>
          <div style={{ fontSize: 11, color: t.textFaint, marginTop: 12 }}>
            These values are read from the backend environment. Edit your .env and restart to change them.
          </div>
        </div>
        <div style={st.card}>
          <h3 style={{ margin: "0 0 16px", fontSize: 15, color: t.textHeading }}>Server</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Field
              label="Anthropic API Key"
              value={settings?.anthropic_api_key_set ? "sk-ant-••••••••••••••••" : "(not set)"}
              type="password"
              disabled
            />
            <Field
              label="Encryption Key Status"
              value={settings?.secret_key_set ? "SPROCKET_SECRET_KEY is set" : "SPROCKET_SECRET_KEY is MISSING"}
              disabled
            />
            <Field label="Browser" value="Chromium (Playwright)" disabled />
          </div>
        </div>
      </div>
    </div>
  );
}
