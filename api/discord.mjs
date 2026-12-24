// POST /api/discord: Discord calls this when someone presses a button on a review.
import crypto from 'node:crypto';
import bot from './_bot.js';

const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
const whisper = (content) => json({ type: 4, data: { content, flags: 64 } });

function signed(raw, sig, ts) {
  try {
    const key = crypto.createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), Buffer.from(bot.PUBLIC_KEY, 'hex')]), format: 'der', type: 'spki' });
    return crypto.verify(null, Buffer.from(ts + raw), key, Buffer.from(sig, 'hex'));
  } catch (e) { return false; }
}

export async function POST(request) {
  const raw = await request.text();
  const sig = request.headers.get('x-signature-ed25519'), ts = request.headers.get('x-signature-timestamp');
  if (!sig || !ts || !signed(raw, sig, ts)) return new Response('bad signature', { status: 401 });
  const i = JSON.parse(raw);
  if (i.type === 1) return json({ type: 1 });
  if (i.type !== 3) return whisper('Nothing to do.');

  const [action, site] = String(i.data.custom_id).split(':');
  const s = Object.hasOwn(bot.SITES, site) ? bot.SITES[site] : null;
  const user = (i.member && i.member.user) || i.user || {};
  if (!s || !['approve', 'reject'].includes(action)) return whisper('Unknown button.');
  if (!s.owners.includes(user.id)) return whisper(`Only the owner of ${s.label} can do that.`);

  const e = i.message.embeds[0], yes = action === 'approve';
  const embed = {
    author: { name: e.author.name }, title: e.title, description: e.description, timestamp: e.timestamp,
    fields: e.fields.map(({ name, value, inline }) => ({ name, value, inline })),
    color: yes ? 0x3ddc84 : 0x6b7280,
    footer: { text: (yes ? 'Approved' : 'Rejected') + ' by ' + (user.global_name || user.username) },
  };
  return json({ type: 7, data: { embeds: [embed], components: bot.buttons(yes ? 'approved' : 'rejected', site), allowed_mentions: { parse: [] } } });
}
