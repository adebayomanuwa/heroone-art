// POST /api/subscribe: adds an email to Hero One's Inner Circle.
// Stored privately in heroone.subscribers and readable only in /studio.
import { configured, originAllowed, isBot, geo, clip, supabase, send, readJson } from './_lib.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function hostOf(u) {
  if (!u) return null;
  try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return null; }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method not allowed' }, { Allow: 'POST' });
  if (!originAllowed(req)) return send(res, 403, { error: 'forbidden' });
  if (isBot(req.headers['user-agent'] || '')) return send(res, 403, { error: 'forbidden' });
  if (!configured()) return send(res, 503, { error: 'not configured' });

  let b;
  try { b = await readJson(req); } catch { return send(res, 400, { error: 'bad request' }); }
  if (b.website) return send(res, 204); // honeypot

  const email = clip(String(b.email || '').trim(), 200);
  if (!email || !EMAIL.test(email)) return send(res, 422, { error: 'invalid email' });

  const g = geo(req);
  const row = {
    email,
    page: clip(b.page, 200),
    referrer_host: clip(hostOf(b.referrer), 120),
    utm_source: clip(b.utm_source, 80),
    utm_medium: clip(b.utm_medium, 80),
    utm_campaign: clip(b.utm_campaign, 80),
    country: g.country,
    city: g.city,
  };

  const r = await supabase('/rest/v1/rpc/heroone_subscribe', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ p_row: row }),
  });
  if (!r.ok) return send(res, 502, { error: 'could not save' });
  return send(res, 201, { ok: true });
}
