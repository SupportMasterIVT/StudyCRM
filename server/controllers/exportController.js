import Lead from '../models/Lead.js';
import Application from '../models/Application.js';
import Transaction, { PayoutTransactionTypes } from '../models/Transaction.js';
import FollowUp from '../models/FollowUp.js';
import { getCounselorPerformance } from './reportController.js';
import { sendExport } from '../utils/exportFile.js';

// Chunk 29 — the whole router is canSeeAll-gated (routes/exports.js), same convention
// as Reports/Finance/Referral-KPIs/Admin-Dashboard: bulk PII export is at least as
// sensitive as viewing an aggregate dashboard, not opened up to per-counsellor scoping.

function dateRangeFilter(from, to) {
  if (!from && !to) return null;
  const range = {};
  if (from) range.$gte = new Date(from);
  if (to) range.$lte = new Date(to);
  return range;
}

const LEAD_COLUMNS = [
  { key: 'leadCode', label: 'Lead Code' },
  { key: 'name', label: 'Name' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'status', label: 'Status' },
  { key: 'source', label: 'Source' },
  { key: 'acquisitionSource', label: 'Acquisition Source' },
  { key: 'assignedToName', label: 'Assigned To' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'targetCountry1', label: 'Target Country' },
  { key: 'targetCourseLevel', label: 'Target Course Level' },
  { key: 'priority', label: 'Priority' },
  { key: 'leadScore', label: 'Lead Score' },
  { key: 'createdAt', label: 'Created At' },
];

export async function exportLeads(req, res) {
  const { status, assignedTo, followUp, unattended, from, to, consentFilter, format = 'csv' } = req.query;
  const query = { deletedAt: null, isChurned: { $ne: true } };
  if (status) query.status = status;
  if (assignedTo) query.assignedTo = assignedTo === 'unassigned' ? null : assignedTo;
  if (followUp === 'today' || followUp === 'pending') {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    const startOfTomorrow = new Date(startOfToday);
    startOfTomorrow.setUTCDate(startOfTomorrow.getUTCDate() + 1);
    query.nextFollowUpDate =
      followUp === 'today'
        ? { $gte: startOfToday, $lt: startOfTomorrow }
        : { $ne: null, $lt: startOfTomorrow };
  }
  if (unattended === 'true') {
    const attendedLeadIds = await FollowUp.distinct('lead');
    query._id = { $nin: attendedLeadIds };
  }
  const createdAtRange = dateRangeFilter(from, to);
  if (createdAtRange) query.createdAt = createdAtRange;
  // "Permission and consent filtering" — this chunk's own bullet. No single obvious
  // rule exists (every lead already requires consentDataProcessing to exist at all),
  // so this is a documented interpretation: an optional narrowing to
  // marketing-consented leads specifically, for a marketing-use export, off by default.
  if (consentFilter === 'marketing') query.consentMarketing = true;

  const leads = await Lead.find(query).sort({ createdAt: -1 }).populate('assignedTo', 'name');
  const rows = leads.map((l) => ({
    leadCode: l.leadCode,
    name: l.name,
    email: l.email,
    phone: l.phone,
    status: l.status,
    source: l.source,
    acquisitionSource: l.acquisitionSource,
    assignedToName: l.assignedTo?.name || '',
    city: l.city,
    state: l.state,
    targetCountry1: l.targetCountry1,
    targetCourseLevel: l.targetCourseLevel,
    priority: l.priority,
    leadScore: l.leadScore,
    createdAt: l.createdAt?.toISOString(),
  }));

  return sendExport(res, 'leads-export', format, rows, LEAD_COLUMNS);
}

const COUNSELOR_PERFORMANCE_COLUMNS = [
  { key: 'name', label: 'Counsellor' },
  { key: 'total', label: 'Total Leads' },
  { key: 'enrolled', label: 'Enrolled' },
  { key: 'rate', label: 'Conversion Rate %' },
];

export async function exportCounselorPerformance(req, res) {
  const { from, to, format = 'csv' } = req.query;
  const rows = await getCounselorPerformance(from, to);
  return sendExport(res, 'counselor-performance-export', format, rows, COUNSELOR_PERFORMANCE_COLUMNS);
}

const APPLICATION_COLUMNS = [
  { key: 'leadCode', label: 'Lead Code' },
  { key: 'leadName', label: 'Lead Name' },
  { key: 'destinationCountry', label: 'Destination Country' },
  { key: 'targetUniversity', label: 'Target University' },
  { key: 'targetCourse', label: 'Target Course' },
  { key: 'intake', label: 'Intake' },
  { key: 'status', label: 'Status' },
  { key: 'offerType', label: 'Offer Type' },
  { key: 'offerDate', label: 'Offer Date' },
  { key: 'depositPaid', label: 'Deposit Paid' },
  { key: 'applicationRef', label: 'Application Ref' },
  { key: 'isChosen', label: 'Chosen' },
  { key: 'createdAt', label: 'Created At' },
];

export async function exportApplications(req, res) {
  const { status, from, to, format = 'csv' } = req.query;
  const query = { deletedAt: null };
  if (status) query.status = status;
  const createdAtRange = dateRangeFilter(from, to);
  if (createdAtRange) query.createdAt = createdAtRange;

  const applications = await Application.find(query).sort({ createdAt: -1 }).populate('lead', 'name leadCode');
  const rows = applications.map((a) => ({
    leadCode: a.lead?.leadCode || '',
    leadName: a.lead?.name || '',
    destinationCountry: a.destinationCountry,
    targetUniversity: a.targetUniversity,
    targetCourse: a.targetCourse,
    intake: a.intake,
    status: a.status,
    offerType: a.offerType,
    offerDate: a.offerDate?.toISOString() || '',
    depositPaid: a.depositPaid ? 'Yes' : 'No',
    applicationRef: a.applicationRef,
    isChosen: a.isChosen ? 'Yes' : 'No',
    createdAt: a.createdAt?.toISOString(),
  }));

  return sendExport(res, 'applications-export', format, rows, APPLICATION_COLUMNS);
}

const REVENUE_COLUMNS = [
  { key: 'leadCode', label: 'Lead Code' },
  { key: 'leadName', label: 'Lead Name' },
  { key: 'txnType', label: 'Type' },
  { key: 'amountINR', label: 'Amount (INR)' },
  { key: 'status', label: 'Status' },
  { key: 'dueDate', label: 'Due Date' },
  { key: 'paidDate', label: 'Paid Date' },
  { key: 'paymentMode', label: 'Payment Mode' },
  { key: 'invoiceRef', label: 'Invoice Ref' },
  { key: 'country', label: 'Country' },
  { key: 'university', label: 'University' },
];

// Revenue export = money coming IN (same direction distinction Chunk 28a's
// getRevenueBySource draws) — payout types are the opposite direction, excluded here
// too. Unlike that dashboard metric (realized-only), every status is included so
// finance can reconcile the full picture, not just what's already realized.
export async function exportRevenue(req, res) {
  const { status, from, to, format = 'csv' } = req.query;
  const query = { deletedAt: null, txnType: { $nin: PayoutTransactionTypes } };
  if (status) query.status = status;
  const dueDateRange = dateRangeFilter(from, to);
  if (dueDateRange) query.dueDate = dueDateRange;

  const transactions = await Transaction.find(query).sort({ createdAt: -1 }).populate('lead', 'name leadCode');
  const rows = transactions.map((t) => ({
    leadCode: t.lead?.leadCode || '',
    leadName: t.lead?.name || '',
    txnType: t.txnType,
    amountINR: t.amountINR,
    status: t.status,
    dueDate: t.dueDate?.toISOString() || '',
    paidDate: t.paidDate?.toISOString() || '',
    paymentMode: t.paymentMode,
    invoiceRef: t.invoiceRef,
    country: t.country,
    university: t.university,
  }));

  return sendExport(res, 'revenue-export', format, rows, REVENUE_COLUMNS);
}
