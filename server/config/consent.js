// Single source of truth for the privacy notice version stamped on a lead at consent
// capture time. Bump this string when the real privacy notice changes — existing leads
// keep whatever version was current when they consented (never back-updated), per the
// blueprint's DPDP compliance requirement.
export const PRIVACY_NOTICE_VERSION = 'v1';
