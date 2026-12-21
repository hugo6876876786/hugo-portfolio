// Vercel serverless function: /api/roblox?places=123,456
// Looks up Roblox games by place ID and returns name, visits, players, icon and screenshots.
const j = async (url) => {
  const r = await fetch(url, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.json();
};

module.exports = async (req, res) => {
  try {
    const places = String(req.query.places || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d+$/.test(s))
      .slice(0, 20);
    if (!places.length) return res.status(400).json({ error: 'no places' });

    // place -> universe
    const uni = {};
    await Promise.all(
      places.map(async (p) => {
        try {
          const d = await j(`https://apis.roblox.com/universes/v1/places/${p}/universe`);
          if (d && d.universeId) uni[p] = d.universeId;
        } catch (e) {}
      })
    );
    const ids = [...new Set(Object.values(uni))];
    if (!ids.length) return res.status(200).json({});
    const list = ids.join(',');

    const [games, icons, thumbs] = await Promise.all([
      j(`https://games.roblox.com/v1/games?universeIds=${list}`).catch(() => ({ data: [] })),
      j(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${list}&returnPolicy=PlaceHolder&size=512x512&format=Png&isCircular=false`).catch(() => ({ data: [] })),
      j(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${list}&countPerUniverse=3&defaults=true&size=768x432&format=Png&isCircular=false`).catch(() => ({ data: [] })),
    ]);

    const out = {};
    for (const p of places) {
      const u = uni[p];
      if (!u) continue;
      const g = (games.data || []).find((x) => x.id === u) || {};
      const ic = (icons.data || []).find((x) => x.targetId === u) || {};
      const th = (thumbs.data || []).find((x) => x.universeId === u) || {};
      out[p] = {
        name: g.name || '',
        visits: g.visits || 0,
        playing: g.playing || 0,
        icon: ic.imageUrl || '',
        // skip Roblox's default placeholder (its targetId is the place itself)
        shots: (th.thumbnails || []).filter((t) => String(t.targetId) !== String(p) && t.state === 'Completed').map((t) => t.imageUrl).filter(Boolean).slice(0, 3),
      };
    }
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.status(200).json(out);
  } catch (e) {
    res.status(500).json({ error: 'failed' });
  }
};
