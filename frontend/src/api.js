const BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000";

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status} ${res.statusText}: ${body}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  jobs: {
    list: () => req("/jobs"),
    get: (id) => req(`/jobs/${id}`),
    create: (data) => req("/jobs", { method: "POST", body: JSON.stringify(data) }),
    update: (id, data) => req(`/jobs/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    delete: (id) => req(`/jobs/${id}`, { method: "DELETE" }),
    runNow: (id) => req(`/jobs/${id}/run`, { method: "POST" }),
  },
  credentials: {
    list: () => req("/credentials"),
    create: (data) => req("/credentials", { method: "POST", body: JSON.stringify(data) }),
    update: (id, data) => req(`/credentials/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    delete: (id) => req(`/credentials/${id}`, { method: "DELETE" }),
  },
  runs: {
    list: (jobId) => req(`/runs${jobId ? `?job_id=${jobId}` : ""}`),
    get: (id) => req(`/runs/${id}`),
    cancel: (id) => req(`/runs/${id}/cancel`, { method: "POST" }),
    screenshotUrl: (runId, stepNo) => `${BASE}/runs/${runId}/screenshots/${stepNo}`,
    events: (runId, { onStep, onStatus, onError }) => {
      const es = new EventSource(`${BASE}/runs/${runId}/events`);
      es.addEventListener("step", (e) => onStep?.(JSON.parse(e.data)));
      es.addEventListener("status", (e) => { onStatus?.(JSON.parse(e.data)); es.close(); });
      es.onerror = (e) => { onError?.(e); es.close(); };
      return () => es.close();
    },
  },
  settings: {
    get: () => req("/settings"),
  },
};
