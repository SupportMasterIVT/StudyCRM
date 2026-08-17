import Lead from '../models/Lead.js';
import ActivityLog from '../models/ActivityLog.js';
import FollowUp from '../models/FollowUp.js';
import Application from '../models/Application.js';
import LeadDocument from '../models/LeadDocument.js';
import { ApiError } from '../middleware/errorHandler.js';

// Identity/profile fields eligible for field-by-field conflict resolution — the
// blueprint's own explicit recommendation for "what does copy unique fields mean"
// (12_BLUEPRINT_INTAKE_DUPLICATES.md) is to surface a comparison for the operator
// rather than apply a silent rule. Deliberately excludes leadCode, timestamps, status,
// and other internal/pipeline fields — those are never part of a "which value is
// correct for this person" decision.
export const MERGEABLE_FIELDS = [
  'name', 'email', 'phone', 'altPhone', 'altEmail', 'dob', 'gender',
  'city', 'areaSociety', 'state',
  'highestQualification', 'qualificationSpecialization', 'passingYear',
  'targetCountry1', 'additionalTargetCountries', 'targetIntake', 'targetCourseLevel', 'targetField', 'budgetRange',
  'parentName', 'parentMobile', 'parentEmail',
  'acquisitionSource', 'sourceDetail', 'campaignEvent',
  'nextAction', 'nextFollowUpDate', 'priority', 'assignedTo',
];

function comparableValue(value) {
  if (value instanceof Date) return value.getTime();
  if (value && typeof value === 'object' && value._id) return String(value._id); // populated ref
  if (value === undefined || value === null) return '';
  return String(value);
}

// Read-only — figures out which of the two leads survives (older leadCode, per the
// blueprint's own rule) and which fields actually differ between them. No writes.
export async function prepareMerge(idA, idB) {
  const [a, b] = await Promise.all([
    Lead.findOne({ _id: idA, deletedAt: null }),
    Lead.findOne({ _id: idB, deletedAt: null }),
  ]);
  if (!a || !b) throw new ApiError(404, 'One or both leads were not found');
  if (String(a._id) === String(b._id)) throw new ApiError(400, 'Cannot merge a lead with itself');
  if (a.status === 'MERGED' || b.status === 'MERGED') {
    throw new ApiError(400, 'One of these leads has already been merged');
  }

  const [survivor, loser] = a.leadCode <= b.leadCode ? [a, b] : [b, a];

  const conflicts = MERGEABLE_FIELDS.filter((field) => {
    const survivorValue = comparableValue(survivor[field]);
    const loserValue = comparableValue(loser[field]);
    if (loserValue === '') return false; // loser has nothing to contribute for this field
    return survivorValue !== loserValue;
  });

  return { survivor, loser, conflicts };
}

// Executes the merge: applies the operator's field resolutions to the survivor,
// re-points every record type in this app that references a Lead, sets the loser to
// the terminal `merged` status (never deleted), and logs the merge on the survivor.
// `resolutions` is { [field]: 'survivor' | 'loser' } — fields not listed keep the
// survivor's existing value.
export async function executeMerge({ idA, idB, resolutions = {}, performedBy }) {
  const { survivor, loser, conflicts } = await prepareMerge(idA, idB);

  for (const field of conflicts) {
    if (resolutions[field] === 'loser') survivor[field] = loser[field];
  }
  survivor.updatedBy = performedBy;
  await survivor.save();

  const previousOwner = loser.assignedTo;
  loser.status = 'MERGED';
  loser.duplicateOfLeadId = survivor._id;
  loser.duplicateFlag = 'No';
  loser.assignedTo = null;
  loser.updatedBy = performedBy;
  await loser.save();

  // Re-point every record type that references a Lead in this app. The blueprint only
  // names ActivityLog and LeadDocument (it doesn't know our schema) — FollowUp and
  // Application are re-pointed too, since leaving them attached to the now-inactive
  // loser would violate "all related information remains available from the surviving
  // lead."
  await Promise.all([
    ActivityLog.updateMany({ entityType: 'Lead', entityId: loser._id }, { entityId: survivor._id }),
    FollowUp.updateMany({ lead: loser._id }, { lead: survivor._id }),
    Application.updateMany({ lead: loser._id }, { lead: survivor._id }),
    LeadDocument.updateMany({ lead: loser._id }, { lead: survivor._id }),
  ]);

  // "Notify both owners" (blueprint) — no real notification system exists yet (Chunk 21
  // is blocked on channel approval), so this is a visible ActivityLog entry naming both
  // prior owners rather than a push/email.
  await ActivityLog.create({
    entityType: 'Lead',
    entityId: survivor._id,
    action: 'merged',
    activityType: 'Merge',
    performedBy,
    subject: `Merged ${loser.leadCode} (${loser.name}) into this lead`,
    stageAtTime: survivor.status,
    meta: {
      mergedLeadCode: loser.leadCode,
      mergedLeadName: loser.name,
      previousOwner: previousOwner ? String(previousOwner) : null,
    },
  });

  return survivor;
}
