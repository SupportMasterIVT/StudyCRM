// Education-level cascade — shared between LeadNew.jsx (create) and LeadDetail.jsx
// (edit) so both ask for the same academic history in the same order. Each level's
// fields are only asked for once highestQualification reaches that far: a Bachelor's
// lead is asked for 10th + 12th + Bachelor's (the full history a real application
// needs), not just their latest qualification.
export const EDUCATION_LEVELS = [
  { key: 'tenth', label: '10th' },
  { key: 'twelfth', label: '12th' },
  { key: 'diploma', label: 'Diploma' },
  { key: 'bachelors', label: "Bachelor's" },
  { key: 'masters', label: "Master's" },
  { key: 'phd', label: 'PhD' },
];

// Neither Diploma nor Bachelor's (and anything built on top of it — Master's, PhD)
// has one fixed path: a polytechnic diploma commonly follows 10th directly rather
// than 12th, and a Bachelor's is commonly entered via lateral entry after a Diploma
// rather than directly after 12th. Both forks are resolved by getCascadeLevels()
// below instead of a fixed lookup, so a Master's lead whose Bachelor's came via a
// lateral-entry Diploma still gets asked for the real path (10th -> Diploma ->
// Bachelor's -> Master's), not a fictional 12th they may never have sat.
function diplomaCascade(diplomaAfterLevel) {
  return diplomaAfterLevel === 'tenth' ? ['tenth', 'diploma'] : ['tenth', 'twelfth', 'diploma'];
}

function bachelorsCascade(diplomaAfterLevel, bachelorsAfterLevel) {
  if (bachelorsAfterLevel === 'diploma') return [...diplomaCascade(diplomaAfterLevel), 'bachelors'];
  return ['tenth', 'twelfth', 'bachelors'];
}

// Resolves the actual cascade for a given lead/form — the one place both LeadNew.jsx
// and LeadDetail.jsx compute this, so they can't drift on either special case.
// diplomaAfterLevel/bachelorsAfterLevel blank/unset default to 'twelfth' (the
// original assumption for each), so existing data without these fields set isn't
// reinterpreted.
export function getCascadeLevels(highestQualification, { diplomaAfterLevel, bachelorsAfterLevel } = {}) {
  switch (highestQualification) {
    case '10th / High School':
      return ['tenth'];
    case '12th / Higher Secondary':
      return ['tenth', 'twelfth'];
    case 'Diploma':
      return diplomaCascade(diplomaAfterLevel);
    case "Bachelor's Degree":
      return bachelorsCascade(diplomaAfterLevel, bachelorsAfterLevel);
    case "Master's Degree":
      return [...bachelorsCascade(diplomaAfterLevel, bachelorsAfterLevel), 'masters'];
    case 'Doctorate (PhD)':
      return [...bachelorsCascade(diplomaAfterLevel, bachelorsAfterLevel), 'masters', 'phd'];
    default:
      return undefined;
  }
}

// Any qualification whose cascade includes a Bachelor's level — these are the ones
// that need the "Bachelor's taken after" fork shown (Master's and PhD sit on top of
// a Bachelor's too, so the same question applies to them).
export const QUALIFICATIONS_WITH_BACHELORS = ["Bachelor's Degree", "Master's Degree", 'Doctorate (PhD)'];

// "Board" means different things at different levels — a school board for 10th/12th,
// but a university (and stream, e.g. "B.Tech Computer Science") from Bachelor's up.
export const BOARD_LABEL_BY_LEVEL = {
  tenth: 'Board',
  twelfth: 'Board',
  diploma: 'Board / Institute',
  bachelors: 'University / Stream',
  masters: 'University / Stream',
  phd: 'University',
};
