// GET /api/reviews?site=hugo: the approved reviews, newest first.
// The Discord channel is the storage: only this bot's own messages marked Approved count.
const bot = require('./_bot.js');

module.exports = async (req, res) => {
  const site = String((req.query || {}).site || 'hugo');
  res.setHeader('access-control-allow-origin', '*');
  if (!Object.hasOwn(bot.SITES, site)) return res.status(400).json({ error: 'unknown site' });
  if (!process.env.DISCORD_BOT_TOKEN) return res.status(200).json([]);
  try {
    const out = [];
    let before = '';
    for (let page = 0; page < 5; page++) {
      const r = await bot.discord(`/channels/${bot.CHANNEL_ID}/messages?limit=100${before}`);
      if (!r.ok) throw new Error('discord ' + r.status);
      const msgs = await r.json();
      for (const m of msgs) {
        const e = (m.embeds || [])[0];
        if (!m.author || m.author.id !== bot.APP_ID || !e || !e.footer) continue;
        if (!e.footer.text.startsWith('Approved') || !e.author || e.author.name !== bot.SITES[site].label) continue;
        const f = (n) => ((e.fields || []).find((x) => x.name === n) || {}).value || '';
        const plain = (t) => String(t || '').replace(/\u200b/g, '');
        const role = plain(f('Role / server'));
        out.push({ name: plain(f('Name')), role: role === '—' ? '' : role, text: plain(e.description), rating: parseInt((/(\d+)\/10/.exec(e.title) || [])[1], 10) || 10 });
      }
      if (msgs.length < 100) break;
      before = '&before=' + msgs[msgs.length - 1].id;
    }
    res.setHeader('cache-control', 'public, max-age=0, s-maxage=20');
    res.status(200).json(out);
  } catch (e) {
    console.error(String(e));
    res.status(502).json({ error: 'Could not load reviews' });
  }
};
