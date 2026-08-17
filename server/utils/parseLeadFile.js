import Papa from 'papaparse';
import * as XLSX from 'xlsx';

// Common header spellings we accept — admins won't always export "name"/"email"/"phone" verbatim.
const HEADER_ALIASES = {
  name: ['name', 'full name', 'lead name', 'student name'],
  email: ['email', 'email address'],
  phone: ['phone', 'phone number', 'mobile', 'mobile number', 'contact number'],
  consent: ['consent', 'data consent', 'dpdp consent', 'consent given', 'data processing consent'],
};

const TRUTHY_CONSENT_VALUES = new Set(['yes', 'y', 'true', '1']);

function isAffirmativeConsent(value) {
  return TRUTHY_CONSENT_VALUES.has(String(value ?? '').trim().toLowerCase());
}

function normalizeRow(raw) {
  const normalized = {};
  for (const [key, value] of Object.entries(raw)) {
    const lowerKey = String(key).trim().toLowerCase();
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(lowerKey) && normalized[field] === undefined) {
        normalized[field] = typeof value === 'string' ? value.trim() : String(value ?? '').trim();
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
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    return XLSX.utils.sheet_to_json(sheet, { defval: '' });
  }

  throw new Error('Unsupported file type — upload a .csv or .xlsx file');
}

// Returns { rows, errors } — rows are candidates ready for dedup-checking, errors are
// row-level problems (per 02_ARCHITECTURE.md: "row 12 missing email") reported back to
// the admin, never silently dropped.
export function parseLeadFile(buffer, filename) {
  const rawRows = readRawRows(buffer, filename);
  const rows = [];
  const errors = [];

  rawRows.forEach((raw, index) => {
    const rowNumber = index + 2; // +1 for header row, +1 for 1-indexing
    const { name, email, phone, consent } = normalizeRow(raw);

    if (!name && !email) return; // skip fully blank rows without flagging them as errors

    if (!name || !email) {
      errors.push({ rowNumber, message: !name ? 'Missing name' : 'Missing email' });
      return;
    }

    // Rejected here, same bucket as missing name/email — not silently defaulted to
    // false and created anyway (Chunk 5: "Active lead creation is rejected without
    // required data-processing consent").
    if (!isAffirmativeConsent(consent)) {
      errors.push({ rowNumber, message: 'Missing data-processing consent' });
      return;
    }

    rows.push({ rowNumber, name, email, phone: phone || '', consent: true });
  });

  return { rows, errors };
}
