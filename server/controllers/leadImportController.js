import Lead from '../models/Lead.js';
import ActivityLog from '../models/ActivityLog.js';
import { parseLeadFile } from '../utils/parseLeadFile.js';
import { buildDuplicateLeadQuery, normalizePhone } from '../utils/dedupKey.js';
import { importRowSchema } from '../utils/validators/leadImportValidators.js';
import { PRIVACY_NOTICE_VERSION } from '../config/consent.js';
import { checkAndLogDuplicate, duplicateFieldsFromResult, linkDuplicateLog } from '../services/duplicateEngine.js';
import { provisionStudentForLead } from '../services/studentProvisioning.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Step 1 of 2 (02_ARCHITECTURE.md: "parse and validate, return a preview... before any
// database write"). Runs the same dedup check as the real import so the admin sees up
// front which rows are new vs. already-existing, without writing anything yet.
export async function previewImport(req, res, next) {
  if (!req.file) return next(new ApiError(400, 'A file is required'));

  let parsed;
  try {
    parsed = parseLeadFile(req.file.buffer, req.file.originalname);
  } catch (err) {
    return next(new ApiError(400, err.message));
  }

  const rows = await Promise.all(
    parsed.rows.map(async (row) => {
      const existing = await Lead.findOne(buildDuplicateLeadQuery(row.email, row.phone)).select('_id');
      return { ...row, status: existing ? 'duplicate' : 'new' };
    })
  );

  const newCount = rows.filter((r) => r.status === 'new').length;
  const duplicateCount = rows.filter((r) => r.status === 'duplicate').length;

  return ok(res, {
    rows,
    errors: parsed.errors,
    summary: {
      totalRows: rows.length + parsed.errors.length,
      newCount,
      duplicateCount,
      errorCount: parsed.errors.length,
    },
  });
}

// Step 2 of 2 — the admin confirms, re-sending the previewed rows. Re-validated and
// re-checked for duplicates here rather than trusted blindly (the DB may have changed
// since preview, and nothing from the frontend is trusted per 04_AI_WORKFLOW_RULES.md).
// Every row either gets created or reported as skipped — never silently dropped.
export async function commitImport(req, res, next) {
  if (!Array.isArray(req.body.rows) || req.body.rows.length === 0) {
    return next(new ApiError(400, 'No rows to import'));
  }

  let created = 0;
  const skippedDuplicate = [];
  const skippedInvalid = [];

  for (const raw of req.body.rows) {
    const result = importRowSchema.safeParse(raw);
    if (!result.success) {
      skippedInvalid.push({ rowNumber: raw?.rowNumber, message: result.error.issues[0]?.message || 'Invalid row' });
      continue;
    }
    const { name, email, phone } = result.data;

    const duplicateCheck = await checkAndLogDuplicate({ name, email, phone }, 'csv_import');
    if (duplicateCheck.tier === 'hard') {
      skippedDuplicate.push({ rowNumber: raw.rowNumber, email });
      continue;
    }

    const lead = await Lead.create({
      name,
      email,
      phone: phone || undefined,
      normalizedPhone: normalizePhone(phone),
      source: 'csv_import',
      status: 'NEW',
      consentDataProcessing: true,
      consentChannel: 'csv_import',
      privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
      consentCapturedAt: new Date(),
      updatedBy: req.user.id,
      ...duplicateFieldsFromResult(duplicateCheck),
    });
    await linkDuplicateLog(duplicateCheck.logId, lead._id);
    await provisionStudentForLead(lead);
    await ActivityLog.create({
      entityType: 'Lead',
      entityId: lead._id,
      action: 'created',
      activityType: 'Created',
      performedBy: req.user.id,
      channel: 'csv_import',
      stageAtTime: 'NEW',
      meta: { source: 'csv_import' },
    });
    created += 1;
  }

  return ok(res, { created, skippedDuplicate, skippedInvalid }, 201);
}
