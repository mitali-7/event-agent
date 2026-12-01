const BASE = import.meta.env.VITE_API || 'http://localhost:5001';
let token = localStorage.getItem('token');
export const hasToken = () => Boolean(token);
export const setToken = (t) => {
  token = t;
  t ? localStorage.setItem('token', t) : localStorage.removeItem('token');
};

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = data.details ? Object.values(data.details).flat().join(', ') : '';
    throw new Error(detail || data.error || 'Request failed');
  }
  return data;
}
