/**
 * Vercel serverless function: forwards the app's /api/* calls to the backend, like the Vite
 * proxy does in development. Needed because Vercel only hosts static files, and an https page
 * cannot call the http backend directly from the browser.
 *
 * Set API_TARGET (e.g. http://172.124.140.90:8080) in Vercel → Project → Settings → Environment Variables.
 * vercel.json sends /api/<path> here as /api/proxy?path=<path>.
 */
const FORWARD = ['content-type', 'accept', 'x-session-token'];

export default async function handler(req, res) {
  const target = (process.env.API_TARGET || '').replace(/\/$/, '');
  if (!target) {
    res.status(500).json({ message: 'API_TARGET is not set in the Vercel project settings.' });
    return;
  }

  const { path = '', ...rest } = req.query;
  const query = new URLSearchParams(rest).toString();
  const url = `${target}/api/${Array.isArray(path) ? path.join('/') : path}${query ? `?${query}` : ''}`;

  // Only these headers go through. The browser's Origin header is dropped so the
  // backend's CORS check does not reject the Vercel domain.
  const headers = {};
  for (const h of FORWARD) if (req.headers[h]) headers[h] = req.headers[h];

  let body;
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.body != null) {
    body = typeof req.body === 'string' || Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body);
  }

  try {
    const r = await fetch(url, { method: req.method, headers, body });
    const type = r.headers.get('content-type');
    if (type) res.setHeader('content-type', type);
    res.status(r.status).send(Buffer.from(await r.arrayBuffer()));
  } catch {
    res.status(502).json({ message: `Cannot reach the backend at ${target}. Is it running?` });
  }
}
