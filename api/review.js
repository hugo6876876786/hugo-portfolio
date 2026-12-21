// Vercel serverless function: POST /api/review
// Sends a visitor's review to Hugo's private Discord channel for approval.
// Needs the environment variable REVIEW_WEBHOOK (a Discord webhook URL) set in Vercel.
// The webhook URL is never sent to the browser.
const hits = new Map();

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const hook = process.env.REVIEW_WEBHOOK;
  if (!hook) return res.status(503).json({ error: 'Reviews are not set up yet.' });

  // simple rate limit: 3 reviews per IP per hour (per server instance)
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 3600e3);
  if (list.length >= 3) return res.status(429).json({ error: 'Too many reviews. Try again later.' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  if (b.website) return res.status(200).json({ ok: true }); // bot trap

  const clean = (v, n) => String(v || '').replace(/@/g, '@\u200b').replace(/\s+/g, ' ').trim().slice(0, n);
  const name = clean(b.name, 40);
  const role = clean(b.role, 60);
  const text = clean(b.text, 600);
  const rating = Math.max(1, Math.min(10, parseInt(b.rating, 10) || 10));
  if (name.length < 2 || text.length < 10) return res.status(400).json({ error: 'Please add your name and a review of at least 10 characters.' });

  list.push(now); hits.set(ip, list);
  try {
    const r = await fetch(hook, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        username: 'Portfolio Reviews',
        allowed_mentions: { parse: [] },
        embeds: [{
          title: `New review: ${rating}/10`,
          description: text,
          color: 0x2f8cff,
          fields: [
            { name: 'Name', value: name, inline: true },
            { name: 'Role / server', value: role || '—', inline: true },
          ],
          footer: { text: 'Tell Claude to add it to the site if you approve it.' },
          timestamp: new Date().toISOString(),
        }],
      }),
    });
    if (!r.ok) throw new Error('webhook ' + r.status);
    res.status(200).json({ ok: true });
  } catch (e) {
    res.status(502).json({ error: 'Could not send your review. Try again later.' });
  }
};
