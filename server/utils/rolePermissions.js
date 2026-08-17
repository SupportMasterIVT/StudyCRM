// Single source of truth for the blueprint's role-preset -> permission-flag mapping
// (11_BLUEPRINT_DATA_MODEL.md's `12_Users_Roles`, table in 15_BLUEPRINT_ALERTS_ROLES.md).
// Roles are named presets over these flags — never hardcode a role-name check where a
// flag check expresses the actual gate (e.g. "can this user see everyone's leads",
// not "is this user literally Owner_Board").

export const EMPLOYEE_ROLES = [
  'owner_board',
  'head_sales_center',
  'counsellor',
  'counsellor_btl',
  'digital_ttl',
  'agent',
  'partner',
];

export const PERMISSION_FLAGS = [
  'canIntake',
  'canOwnLeads',
  'canChangeStage',
  'canMerge',
  'canSeeAll',
  'canEditConfig',
];

const ALL = { canIntake: true, canOwnLeads: true, canChangeStage: true, canMerge: true, canSeeAll: true, canEditConfig: true };
const COUNSELLOR_FLAGS = { canIntake: true, canOwnLeads: true, canChangeStage: true, canMerge: false, canSeeAll: false, canEditConfig: false };
const INTAKE_ONLY = { canIntake: true, canOwnLeads: false, canChangeStage: false, canMerge: false, canSeeAll: false, canEditConfig: false };

export const ROLE_PERMISSION_PRESETS = {
  owner_board: ALL,
  head_sales_center: ALL,
  counsellor: COUNSELLOR_FLAGS,
  counsellor_btl: COUNSELLOR_FLAGS,
  digital_ttl: { canIntake: true, canOwnLeads: false, canChangeStage: false, canMerge: false, canSeeAll: true, canEditConfig: false },
  agent: INTAKE_ONLY,
  partner: INTAKE_ONLY,
};

export function permissionsForRole(role) {
  const preset = ROLE_PERMISSION_PRESETS[role];
  if (!preset) throw new Error(`Unknown employee role: ${role}`);
  return { ...preset };
}
