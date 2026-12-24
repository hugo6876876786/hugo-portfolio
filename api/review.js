// POST /api/review: a visitor's review goes to Discord with Approve / Reject buttons.
// Needs DISCORD_BOT_TOKEN in Vercel
// (until that is set it falls back to the old REVIEW_WEBHOOK).
const bot = require('./_bot.js');
const hits = new Map();

module.exports = async (req, res) => {
  const origin = String(req.headers.origin || '');
  const site = origin ? Object.keys(bot.SITES).find((k) => bot.SITES[k].origin === origin) : 'hugo';
  if (site && origin) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('access-control-allow-headers', 'content-type');
    res.setHeader('access-control-allow-methods', 'POST');
  }
  res.setHeader('vary', 'origin');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!site) return res.status(403).json({ error: 'Unknown site.' });
  const hook = process.env.REVIEW_WEBHOOK, token = process.env.DISCORD_BOT_TOKEN;
  if (!token && !hook) return res.status(503).json({ error: 'Reviews are not set up yet.' });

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
  const name = clean(b.name, 40), role = clean(b.role, 60), text = clean(b.text, 600);
  const rating = Math.max(1, Math.min(10, parseInt(b.rating, 10) || 10));
  if (name.length < 2 || text.length < 10) return res.status(400).json({ error: 'Please add your name and a review of at least 10 characters.' });

  const s = bot.SITES[site];
  const msg = {
    allowed_mentions: { parse: [] },
    embeds: [{
      author: { name: s.label },
      title: `New review: ${rating}/10`,
      description: text,
      color: s.color,
      fields: [{ name: 'Name', value: name, inline: true }, { name: 'Role / server', value: role || '—', inline: true }],
      footer: { text: 'Waiting for approval' },
      timestamp: new Date().toISOString(),
    }],
  };
  try {
    const r = token
      ? await bot.discord(`/channels/${bot.CHANNEL_ID}/messages`, { method: 'POST', body: JSON.stringify({ ...msg, components: bot.buttons('pending', site) }) })
      : await fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'Portfolio Reviews', ...msg }) });
    if (!r.ok) throw new Error('discord ' + r.status);
    list.push(now); hits.set(ip, list);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error(String(e));
    res.status(502).json({ error: 'Could not send your review. Try again later.' });
  }
};
