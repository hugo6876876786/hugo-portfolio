// Vercel serverless function: /api/invite?codes=abc,def
// Looks up Discord invites and returns server name, icon, banner, online and member counts.
module.exports = async (req, res) => {
  try {
    const codes = String(req.query.codes || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[A-Za-z0-9-]+$/.test(s))
      .slice(0, 20);
    if (!codes.length) return res.status(400).json({ error: 'no codes' });

    const out = {};
    await Promise.all(
      codes.map(async (c) => {
        try {
          const r = await fetch(`https://discord.com/api/v10/invites/${c}?with_counts=true`);
          if (!r.ok) return;
          const d = await r.json();
          const g = d.guild || {};
          const cdn = 'https://cdn.discordapp.com';
          out[c] = {
            name: g.name || '',
            desc: g.description || '',
            icon: g.icon ? `${cdn}/icons/${g.id}/${g.icon}.${g.icon.startsWith('a_') ? 'gif' : 'png'}?size=256` : '',
            banner: g.banner ? `${cdn}/banners/${g.id}/${g.banner}.${g.banner.startsWith('a_') ? 'gif' : 'png'}?size=1024` : '',
            splash: g.splash ? `${cdn}/splashes/${g.id}/${g.splash}.png?size=1024` : '',
            online: d.approximate_presence_count || 0,
            members: d.approximate_member_count || 0,
          };
        } catch (e) {}
      })
    );
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.status(200).json(out);
  } catch (e) {
    res.status(500).json({ error: 'failed' });
  }
};
