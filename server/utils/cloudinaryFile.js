// Shared by any per-entity file upload (the brochure Document library, and per-lead
// LeadDocument attachments) — the same Cloudinary delivery quirks apply to both, and
// this logic took real debugging to get right (see server/models/CHANGELOG.md,
// 2026-07-27 entries), so it lives in one place rather than being copy-pasted.

// Cloudinary's `resource_type: 'auto'` classifies PDFs as `image` (so it can rasterize
// pages), but newer Cloudinary accounts block direct delivery of PDFs served under the
// image path by default (a security setting, returns 401) — same restriction applies to
// ZIP. Forcing `raw` for anything that isn't a genuine image/video sidesteps this
// entirely; verified directly against a real account rather than assumed. Genuine images
// still get 'auto' so Cloudinary can still optimize/transform them.
export function resourceTypeFor(mimetype) {
  if (mimetype?.startsWith('image/') || mimetype?.startsWith('video/')) return 'auto';
  return 'raw';
}

export function fileExtension(filename) {
  const match = filename.match(/\.([^/.]+)$/);
  return match ? match[1] : '';
}

// Cloudinary auto-detects and appends the correct extension when serving image/video
// ('auto') uploads — embedding one in the public_id ourselves would double it (e.g.
// "photo.jpg.jpg"). Raw delivery does no content inspection at all: without an
// extension in the public_id, Cloudinary serves it as generic
// `Content-Type: application/octet-stream` with `Content-Disposition: attachment` by
// default — forcing every link (preview, download, print) to trigger a download
// instead of an inline view, regardless of what the frontend does. So raw uploads must
// keep the extension; image/video uploads must not.
export function buildFilename(originalname, resourceType) {
  const stamped = `${Date.now()}-${originalname}`;
  return resourceType === 'raw' ? stamped : stamped.replace(/\.[^/.]+$/, '');
}
