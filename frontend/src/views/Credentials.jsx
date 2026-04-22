import { useEffect, useState } from "react";
import { useTheme, getStyles } from "../theme.js";
import { Icons } from "../icons.jsx";
import { Field, ErrorBanner, EmptyState } from "../components/shared.jsx";
import { api } from "../api.js";

export default function CredentialsView() {
  const t = useTheme();
  const st = getStyles(t);
  const [creds, setCreds] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", domain: "", username: "", password: "" });
  const [error, setError] = useState(null);

  const load = () => api.credentials.list().then(setCreds).catch(setError);
  useEffect(() => { load(); }, []);

  const save = async () => {
    try {
      await api.credentials.create(form);
      setForm({ name: "", domain: "", username: "", password: "" });
      setShowAdd(false);
      load();
    } catch (err) { setError(err); }
  };

  const remove = async (c) => {
    if (!confirm(`Delete credential "${c.name}"?`)) return;
    try {
      await api.credentials.delete(c.id);
      load();
    } catch (err) { setError(err); }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28 }}>
        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: t.textHeading }}>Credential Vault</h2>
        <button onClick={() => setShowAdd(!showAdd)} style={st.btnPrimary}>
          {Icons.plus}<span style={{ marginLeft: 6 }}>Add Credential</span>
        </button>
      </div>
      <ErrorBanner error={error} onDismiss={() => setError(null)} />
      <div style={{ ...st.card, marginBottom: 24, borderLeft: `3px solid ${t.warnBorder}`, padding: "12px 16px" }}>
        <div style={{ fontSize: 12, color: t.warnText, fontWeight: 600, marginBottom: 4 }}>Encryption</div>
        <div style={{ fontSize: 12, color: t.textMuted }}>
          All credentials are encrypted at rest using Fernet symmetric encryption. The master key is stored as the
          SPROCKET_SECRET_KEY environment variable and never persists on disk. Credentials are decrypted in memory only
          during job execution, and are never included in LLM prompts or step logs.
        </div>
      </div>
      {showAdd && (
        <div style={{ ...st.card, marginBottom: 20, borderLeft: `3px solid ${t.accent}` }}>
          <h3 style={{ margin: "0 0 16px", fontSize: 15, color: t.textHeading }}>Add Credential</h3>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, maxWidth: 560 }}>
            <Field label="Label" placeholder="e.g. Chase Banking" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
            <Field label="Domain" placeholder="e.g. chase.com" mono value={form.domain} onChange={(v) => setForm({ ...form, domain: v })} />
            <Field label="Username" placeholder="user@email.com" value={form.username} onChange={(v) => setForm({ ...form, username: v })} />
            <Field label="Password" placeholder="••••••••" type="password" value={form.password} onChange={(v) => setForm({ ...form, password: v })} />
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
            <button style={st.btnPrimary} onClick={save}>Save</button>
            <button style={st.btnGhost} onClick={() => setShowAdd(false)}>Cancel</button>
          </div>
        </div>
      )}
      {creds.length === 0 ? <EmptyState>No credentials yet — add one above.</EmptyState> : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {creds.map((c) => (
            <div key={c.id} style={{ ...st.card, display: "grid", gridTemplateColumns: "2fr 1fr 1fr 80px", alignItems: "center", gap: 16 }}>
              <div>
                <div style={{ fontWeight: 600, color: t.textHeading, fontSize: 14, marginBottom: 2 }}>{c.name}</div>
                <div style={{ fontSize: 12, color: t.textFaint, fontFamily: "'JetBrains Mono', monospace" }}>{c.username}</div>
              </div>
              <div style={{ fontSize: 12, color: t.textMuted, fontFamily: "'JetBrains Mono', monospace" }}>{c.domain}</div>
              <div style={{ fontSize: 12, color: t.textFaint }}>
                {c.used_by.length > 0 ? `Used by ${c.used_by.length} job${c.used_by.length > 1 ? "s" : ""}` : "Unused"}
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button style={{ ...st.btnSmall, color: t.errorFg }} onClick={() => remove(c)}>{Icons.trash}</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
