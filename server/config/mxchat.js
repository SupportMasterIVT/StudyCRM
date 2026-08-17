// Chunk 35 — same optional-until-configured convention as config/mailer.js and
// config/cloudinary.js: the server boots fine and every other feature works with
// nothing set here, the poller just skips itself (see jobs/mxchatPoll.js).
export const isMxChatConfigured = () =>
  Boolean(process.env.MXCHAT_API_TOKEN && process.env.MXCHAT_SITE_URL);

export const mxchatConfig = {
  get siteUrl() {
    return (process.env.MXCHAT_SITE_URL || '').replace(/\/+$/, '');
  },
  get apiToken() {
    return process.env.MXCHAT_API_TOKEN || '';
  },
  // MxChat's own public documentation (mxchat.ai/documentation/mxchat-core) confirms
  // the REST API lives under a `/wp-json/mxchat/v1/` namespace and is bearer-token
  // authenticated, but does not publish the exact resource path for reading
  // transcripts/sessions (only `/wp-json/mxchat/v1/nonce` is named as an example, and
  // that's an unrelated widget-security endpoint, not the transcripts one). This is
  // therefore a best-effort default, overridable without a code change once the real
  // path is confirmed from the site's own Settings → API Access page — see
  // mxchatClient.js for the full explanation.
  get transcriptsPath() {
    return process.env.MXCHAT_TRANSCRIPTS_PATH || '/wp-json/mxchat/v1/transcripts';
  },
};
