import Papa from 'papaparse';
import * as XLSX from 'xlsx';

// Common header spellings we accept for the university/programme bulk uploader —
// mirrors the field names in studyatw_tracker/app/schemas.py's ProgrammeCreate.
const HEADER_ALIASES = {
  record_code: ['record code', 'record_code', 'code'],
  country: ['country'],
  university: ['university', 'university name'],
  campus: ['campus'],
  degree_level: ['degree level', 'degree_level', 'level'],
  course_field: ['course/field', 'course field', 'course_field', 'field'],
  intake_label: ['intake', 'intake label', 'intake_label'],
  intake_start: ['intake start', 'intake_start'],
  priority_deadline: ['priority deadline', 'priority_deadline'],
  final_deadline: ['final deadline', 'final_deadline'],
  tuition_inr_approx: ['tuition (inr approx)', 'tuition inr approx', 'tuition_inr_approx', 'tuition'],
  min_ielts: ['min ielts', 'min_ielts', 'ielts'],
  scholarship_likely: ['scholarship likely', 'scholarship_likely'],
  post_study_work: ['post study work', 'post_study_work'],
  status: ['status'],
  source_url: ['source url', 'source_url', 'url'],
  counsellor_notes: ['counsellor notes', 'counsellor_notes', 'notes'],
};

// The tracker's ProgrammeIntake table's exact NOT-NULL columns (confirmed from
// studyatw_tracker/app/models.py) — anything else is nullable or has a default.
const REQUIRED_FIELDS = ['record_code', 'country', 'university', 'degree_level', 'course_field', 'intake_label'];
const NUMBER_FIELDS = ['tuition_inr_approx', 'min_ielts'];
const DATE_FIELDS = ['intake_start', 'priority_deadline', 'final_deadline'];

function normalizeRow(raw) {
  const normalized = {};
  for (const [key, value] of Object.entries(raw)) {
    const lowerKey = String(key).trim().toLowerCase();
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(lowerKey) && normalized[field] === undefined) {
        normalized[field] = value;
      }
    }
  }
  return normalized;
}

function readRawRows(buffer, filename) {
  const ext = filename.split('.').pop().toLowerCase();

  if (ext === 'csv') {
    const parsed = Papa.parse(buffer.toString('utf-8'), { header: true, skipEmptyLines: true });
    return parsed.data;
  }

  if (ext === 'xlsx' || ext === 'xls') {
    // cellDates: true so a real Excel date cell comes through as a JS Date object
    // instead of a serial number, which toDateString below can then format properly.
    const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    return XLSX.utils.sheet_to_json(sheet, { defval: '' });
  }

  throw new Error('Unsupported file type — upload a .csv or .xlsx file');
}

function toRequiredString(value) {
  return typeof value === 'string' ? value.trim() : String(value ?? '').trim();
}

function toNullableString(value) {
  const str = toRequiredString(value);
  return str === '' ? null : str;
}

function toNullableNumber(value) {
  if (value === '' || value === null || value === undefined) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toNullableDateString(value) {
  if (value === '' || value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().split('T')[0];
  return toRequiredString(value);
}

// Returns { rows, errors } — rows are candidates ready for duplicate-checking against
// the tracker, errors are row-level problems reported back to the admin, never
// silently dropped (same convention as parseLeadFile.js).
export function parseProgrammeFile(buffer, filename) {
  const rawRows = readRawRows(buffer, filename);
  const rows = [];
  const errors = [];

  rawRows.forEach((raw, index) => {
    const rowNumber = index + 2; // +1 for header row, +1 for 1-indexing
    const normalized = normalizeRow(raw);

    const isBlank = Object.values(normalized).every((v) => v === undefined || v === '');
    if (isBlank) return; // skip fully blank rows without flagging them as errors

    const missing = REQUIRED_FIELDS.filter((field) => !toRequiredString(normalized[field] ?? ''));
    if (missing.length > 0) {
      errors.push({ rowNumber, message: `Missing ${missing.join(', ')}` });
      return;
    }

    const row = { rowNumber };
    for (const field of Object.keys(HEADER_ALIASES)) {
      const value = normalized[field];
      if (REQUIRED_FIELDS.includes(field)) {
        row[field] = toRequiredString(value);
      } else if (NUMBER_FIELDS.includes(field)) {
        row[field] = toNullableNumber(value);
      } else if (DATE_FIELDS.includes(field)) {
        row[field] = toNullableDateString(value);
      } else {
        row[field] = toNullableString(value);
      }
    }
    row.status = row.status || 'Open';

    rows.push(row);
  });

  return { rows, errors };
}
