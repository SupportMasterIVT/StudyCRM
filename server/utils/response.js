// Enforces the single JSON response shape from 03_CODE_STANDARDS.md everywhere.
export function ok(res, data, status = 200) {
  return res.status(status).json({ success: true, data, error: null });
}

// `data` lets a caller attach structured detail to an error response (e.g. the stage
// gate's [{ type, item, status }] failure list) — 13_BLUEPRINT_PIPELINE_GATES.md is
// explicit that gate failures must be structured, not a concatenated string, so the UI
// can render/link each missing item individually. Defaults to null so every existing
// ApiError usage is unaffected.
export function fail(res, status, message, data = null) {
  return res.status(status).json({ success: false, data, error: message });
}
