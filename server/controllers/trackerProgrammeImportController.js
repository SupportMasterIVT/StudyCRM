import * as XLSX from 'xlsx';
import { parseProgrammeFile } from '../utils/parseProgrammeFile.js';
import { programmeImportRowSchema } from '../utils/validators/programmeImportValidators.js';
import { trackerRequest } from '../services/trackerProxy.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

const TEMPLATE_HEADERS = [
  'Record Code', 'Country', 'University Name', 'Degree Level', 'Course/Field', 'Intake',
  'Intake Start', 'Priority Deadline', 'Final Deadline', 'Tuition (INR approx)', 'Min IELTS',
  'Scholarship Likely', 'Post Study Work', 'Status', 'Source URL', 'Counsellor Notes',
];

function toApiError(err, fallbackStatus = 502) {
  return new ApiError(err.statusCode || fallbackStatus, err.message);
}

// Step 1 of 2 — parse and validate, return a preview (which rows are new vs. already
// exist in the tracker, which are invalid) before anything is written. Mirrors
// leadImportController.js#previewImport's shape and intent.
export async function previewProgrammeImport(req, res, next) {
  if (!req.file) return next(new ApiError(400, 'A file is required'));

  let parsed;
  try {
    parsed = parseProgrammeFile(req.file.buffer, req.file.originalname);
  } catch (err) {
    return next(new ApiError(400, err.message));
  }

  let existing;
  try {
    // The tracker's list endpoint defaults to status=Open, so a duplicate record_code
    // against a Closed/Limited programme won't be flagged here — but commitProgrammeImport
    // below still catches it via the tracker's own uniqueness check, so nothing is
    // actually at risk of being double-created; this preview is just slightly less
    // complete for non-Open programmes.
    existing = await trackerRequest('GET', '/programmes');
  } catch (err) {
    return next(toApiError(err));
  }
  const existingCodes = new Set((existing || []).map((p) => p.record_code));

  const rows = parsed.rows.map((row) => ({
    ...row,
    status: existingCodes.has(row.record_code) ? 'duplicate' : 'new',
  }));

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

// Step 2 of 2 — the admin confirms, re-sending the previewed rows. Re-validated here
// (nothing from the client is trusted) and written one row at a time to the tracker's
// own POST /programmes, which already handles the source_url/record_code checks, the
// audit log, and rebuild_alerts — no new tracker-side code needed. Every row either
// gets created or reported as skipped/failed — never silently dropped.
export async function commitProgrammeImport(req, res, next) {
  if (!Array.isArray(req.body.rows) || req.body.rows.length === 0) {
    return next(new ApiError(400, 'No rows to import'));
  }

  const createdRows = [];
  const skippedDuplicate = [];
  const skippedInvalid = [];
  const failed = [];

  for (const raw of req.body.rows) {
    const result = programmeImportRowSchema.safeParse(raw);
    if (!result.success) {
      skippedInvalid.push({ rowNumber: raw?.rowNumber, message: result.error.issues[0]?.message || 'Invalid row' });
      continue;
    }
    const { rowNumber, ...payload } = result.data;

    try {
      const created = await trackerRequest('POST', '/programmes', payload);
      createdRows.push({ rowNumber, recordCode: created.record_code });
    } catch (err) {
      if (err.statusCode === 400 && /already exists/i.test(err.message)) {
        skippedDuplicate.push({ rowNumber, recordCode: payload.record_code });
      } else {
        failed.push({ rowNumber, recordCode: payload.record_code, message: err.message });
      }
    }
  }

  return ok(res, { created: createdRows.length, createdRows, skippedDuplicate, skippedInvalid, failed }, 201);
}

// Starter .xlsx so a non-technical uploader always begins from a known-good layout.
export function downloadProgrammeImportTemplate(req, res) {
  const worksheet = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Universities');
  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="university-import-template.xlsx"');
  res.send(buffer);
}
