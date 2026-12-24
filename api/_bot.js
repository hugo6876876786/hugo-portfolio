// Settings shared by the review bot files. Files starting with _ are not public pages.
// These IDs are not secret. The bot TOKEN is secret: it only lives in Vercel as DISCORD_BOT_TOKEN.
const HUGO = '1402254243456352286';
module.exports = {
  APP_ID: '1585602986862972940',
  PUBLIC_KEY: '2b28b18267a6fdfdee43fef990ac09a4912e90baa10a419953dbc94f6079b356',
  CHANNEL_ID: '1584422772048924732',
  // who may press the buttons for each site
  SITES: {
    hugo: { label: "Hugo's portfolio", origin: 'https://hugo-portfolio-rosy.vercel.app', owners: [HUGO], color: 0x2f8cff },
  },
  buttons(state, site) {
    const b = (style, label, action) => ({ type: 2, style, label, custom_id: action + ':' + site });
    const row = {
      pending: [b(3, 'Approve', 'approve'), b(4, 'Reject', 'reject')],
      approved: [b(2, 'Remove from site', 'reject')],
      rejected: [b(2, 'Approve after all', 'approve')],
    }[state];
    return [{ type: 1, components: row }];
  },
  discord(path, init = {}) {
    return fetch('https://discord.com/api/v10' + path, { ...init, headers: { authorization: 'Bot ' + process.env.DISCORD_BOT_TOKEN, 'content-type': 'application/json' } });
  },
};
