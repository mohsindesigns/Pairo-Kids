// Minimal Tripo v3 client (https://developers.tripo3d.ai). Every call uses the client's own key.
export const TRIPO_MODELS = ['v3.1-20260211', 'v3.0-20250812', 'v2.5-20250123'];
const base = () => (process.env.TRIPO_API_BASE || 'https://openapi.tripo3d.ai/v3').replace(/\/$/, '');

export class TripoError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

function friendly(status, body) {
  const msg = (body && (body.message || body.error_message || (body.error && body.error.message))) || '';
  if (status === 401 || status === 403) return 'Tripo rejected the API key. Check the key in your dashboard.';
  if (status === 402 || /credit|balance|insufficient/i.test(msg)) return 'Not enough Tripo credits on this key.';
  if (status === 429) return 'Tripo is rate limiting this key. Try again in a minute.';
  return msg ? `Tripo: ${msg}` : `Tripo returned an error (${status}).`;
}

async function call(key, method, p, body) {
  let res;
  try {
    res = await fetch(base() + p, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
      signal: AbortSignal.timeout(120000)
    });
  } catch (e) { throw new TripoError(0, 'Could not reach Tripo: ' + (e.message || e)); }
  const j = await res.json().catch(() => ({}));
  if (!res.ok || (j.code != null && j.code !== 0)) throw new TripoError(res.status, friendly(res.status, j), j.code);
  return j.data || {};
}

export async function uploadImage(key, png, name = 'view.png') {
  const fd = new FormData();
  fd.append('file', new Blob([png], { type: 'image/png' }), name);
  const d = await call(key, 'POST', '/files', fd);
  if (!d.file_token) throw new TripoError(500, 'Tripo did not return a file token.');
  return d.file_token;
}

// views: { front, left?, back?, right? } → file tokens. One view = image-to-model, more = multiview.
export async function createTask(key, tokens, o = {}) {
  const common = {
    model: TRIPO_MODELS.includes(o.model) ? o.model : TRIPO_MODELS[0],
    texture: true,
    pbr: true,
    texture_quality: ['standard', 'detailed'].includes(o.quality) ? o.quality : 'detailed',
    ...(o.face_limit ? { face_limit: o.face_limit } : {})
  };
  const n = ['left', 'back', 'right'].filter((v) => tokens[v]).length;
  const d = n === 0
    ? await call(key, 'POST', '/generation/image-to-model', { ...common, input: tokens.front, orientation: 'align_image' })
    // multiview takes "inputs" (plural): one { view: file_token } entry per photo; front is required
    : await call(key, 'POST', '/generation/multiview-to-model', { ...common, inputs: ['front', 'left', 'back', 'right'].filter((v) => tokens[v]).map((v) => ({ [v]: tokens[v] })) });
  if (!d.task_id) throw new TripoError(500, 'Tripo did not return a task id.');
  return d.task_id;
}

export const getTask = (key, id) => call(key, 'GET', `/tasks/${encodeURIComponent(id)}`);
export const balance = (key) => call(key, 'GET', '/account/balance');
