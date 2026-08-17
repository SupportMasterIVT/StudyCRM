import Lead, { LeadPipelineOrder } from '../models/Lead.js';
import Counselor from '../models/Counselor.js';
import Application from '../models/Application.js';
import Alert from '../models/Alert.js';
import LeadDocument from '../models/LeadDocument.js';
import { SUBMITTED_OR_BEYOND, OFFER_OR_BEYOND, getExitReadiness } from '../services/stageGate.js';
import { ok } from '../utils/response.js';

// "Active" excludes LOST/MERGED/ENROLLED per the blueprint's own KPI table, plus
// ALUMNI (not in the blueprint's literal text, but an alumnus obviously isn't an
// active prospect — same closed-set reasoning scoreRecalcSweep.js already uses; a
// documented deviation, not a silent guess).
const CLOSED_STATUSES = ['LOST', 'MERGED', 'ENROLLED', 'ALUMNI'];

// 16_BLUEPRINT_MODULES.md "KPI dashboard" (Chunk 28) — 10 metrics, 4 zero-targets, one
// >=50% target. Only ALT-04 (overdue) and ALT-09 (unowned) persist an Alert document
// (seed/alertRules.js: mechanism 'scheduled'); ALT-01 (duplicate) and ALT-07 (HRDA
// pending) are 'synchronous' and never persist one, so those two read directly off
// Lead/LeadDocument instead, matching this KPI table's own literal Source column.
async function getKpiMetrics(from, to) {
  const activeQuery = { deletedAt: null, status: { $nin: CLOSED_STATUSES } };

  const newLeadsMatch = { deletedAt: null, status: { $nin: CLOSED_STATUSES } };
  if (from || to) {
    newLeadsMatch.createdAt = {};
    if (from) newLeadsMatch.createdAt.$gte = new Date(from);
    if (to) newLeadsMatch.createdAt.$lte = new Date(to);
  } else {
    newLeadsMatch.createdAt = { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) };
  }

  const [
    activeLeads,
    newLeadsThisWeek,
    overdueNextActions,
    unassignedLeads,
    duplicateAlertsOpen,
    hrdaPendingLeadIds,
    btlReferralActiveLeads,
    applicationsSubmitted,
    offersInHand,
    avgScoreResult,
  ] = await Promise.all([
    Lead.countDocuments(activeQuery),
    Lead.countDocuments(newLeadsMatch),
    Alert.countDocuments({ alertCode: 'ALT-04', status: 'Open' }),
    Alert.countDocuments({ alertCode: 'ALT-09', status: 'Open' }),
    Lead.countDocuments({ deletedAt: null, duplicateFlag: 'ALERT' }),
    Lead.find({ deletedAt: null, status: 'VISA_PREP', hrdaRequired: true }).select('_id'),
    Lead.countDocuments({
      ...activeQuery,
      $or: [{ acquisitionSource: /^BTL_/ }, { acquisitionSource: 'Referral' }],
    }),
    Application.countDocuments({ deletedAt: null, status: { $in: SUBMITTED_OR_BEYOND } }),
    Application.countDocuments({ deletedAt: null, status: { $in: OFFER_OR_BEYOND } }),
    Lead.aggregate([{ $match: activeQuery }, { $group: { _id: null, avg: { $avg: '$leadScore' } } }]),
  ]);

  // Leads in VISA_PREP with HRDA required but not Completed on any tracked requirement
  // document — same per-lead definition stageGate.js's checkAttestations uses,
  // translated into a bulk check rather than duplicated as a second formula.
  let hrdaPendingInVisaPrep = 0;
  if (hrdaPendingLeadIds.length > 0) {
    const leadIds = hrdaPendingLeadIds.map((l) => l._id);
    const completedLeadIds = await LeadDocument.distinct('lead', {
      lead: { $in: leadIds },
      deletedAt: null,
      documentRequirement: { $ne: null },
      hrdaStatus: 'Completed',
    });
    const completedSet = new Set(completedLeadIds.map(String));
    hrdaPendingInVisaPrep = leadIds.filter((id) => !completedSet.has(String(id))).length;
  }

  return {
    activeLeads,
    newLeadsThisWeek,
    overdueNextActions,
    unassignedLeads,
    duplicateAlertsOpen,
    hrdaPendingInVisaPrep,
    pctBtlReferral: activeLeads ? Math.round((btlReferralActiveLeads / activeLeads) * 100) : 0,
    applicationsSubmitted,
    offersInHand,
    avgLeadScore: avgScoreResult[0] ? Math.round(avgScoreResult[0].avg * 10) / 10 : 0,
  };
}

// Chunk 29 — extracted so the Exports feature reuses the exact same calculation
// getReportsOverview's own "Conversion by Counselor" panel uses, rather than a second,
// differently-shaped rollup. `from`/`to` are optional (undefined = no date filter,
// matching this endpoint's original, always-unscoped behavior).
export async function getCounselorPerformance(from, to) {
  const leadMatch = { deletedAt: null, assignedTo: { $ne: null } };
  if (from || to) {
    leadMatch.createdAt = {};
    if (from) leadMatch.createdAt.$gte = new Date(from);
    if (to) leadMatch.createdAt.$lte = new Date(to);
  }

  const [counselorRows, counselors] = await Promise.all([
    Lead.aggregate([
      { $match: leadMatch },
      {
        $group: {
          _id: '$assignedTo',
          total: { $sum: 1 },
          enrolled: { $sum: { $cond: [{ $eq: ['$status', 'ENROLLED'] }, 1, 0] } },
        },
      },
    ]),
    Counselor.find({ deletedAt: null, canOwnLeads: true }).select('name'),
  ]);

  const namesById = Object.fromEntries(counselors.map((c) => [String(c._id), c.name]));
  return counselorRows
    .filter((row) => namesById[String(row._id)])
    .map((row) => ({
      counselorId: row._id,
      name: namesById[String(row._id)],
      total: row.total,
      enrolled: row.enrolled,
      rate: row.total ? Math.round((row.enrolled / row.total) * 100) : 0,
    }));
}

// canSeeAll-gated analytics (01_PROJECT_OVERVIEW.md: "reporting/conversion metrics").
export async function getReportsOverview(req, res) {
  const { from, to } = req.query;

  const [totalLeads, enrolledCount, sourceRows, acquisitionSourceRows, byCounselor, countryRows, kpis] = await Promise.all([
    Lead.countDocuments({ deletedAt: null }),
    Lead.countDocuments({ deletedAt: null, status: 'ENROLLED' }),
    Lead.aggregate([{ $match: { deletedAt: null } }, { $group: { _id: '$source', count: { $sum: 1 } } }]),
    Lead.aggregate([
      { $match: { deletedAt: null, acquisitionSource: { $nin: [null, ''] } } },
      { $group: { _id: '$acquisitionSource', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    // No from/to passed here — preserves this endpoint's exact existing behavior
    // (byCounselor was never date-scoped before this chunk). Chunk 29's export reuses
    // the same helper WITH from/to for its own date-range filter.
    getCounselorPerformance(),
    Application.aggregate([
      { $match: { deletedAt: null, destinationCountry: { $nin: [null, ''] } } },
      { $group: { _id: '$destinationCountry', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 1 },
    ]),
    getKpiMetrics(from, to),
  ]);

  const bySource = sourceRows.map((row) => ({ source: row._id, count: row.count }));
  const byAcquisitionSource = acquisitionSourceRows.map((row) => ({ source: row._id, count: row.count }));

  const totalApplicationsWithCountry = await Application.countDocuments({
    deletedAt: null,
    destinationCountry: { $nin: [null, ''] },
  });
  const topCountry = countryRows[0]
    ? {
        name: countryRows[0]._id,
        pct: totalApplicationsWithCountry ? Math.round((countryRows[0].count / totalApplicationsWithCountry) * 100) : 0,
      }
    : null;

  return ok(res, {
    totalLeads,
    enrolledCount,
    conversionRate: totalLeads ? Math.round((enrolledCount / totalLeads) * 100) : 0,
    bySource,
    byAcquisitionSource,
    byCounselor,
    topCountry,
    ...kpis,
  });
}

// Chunk 28a — Admin BA Dashboard (20_BLUEPRINT_ADMIN_DASHBOARD.md). canSeeAll-gated at
// the route (routes/reports.js). Built against real, mostly-currently-empty data (same
// "structure now, real numbers later" precedent Chunk 23a set) rather than waiting or
// fabricating anything.
export async function getAdminDashboard(req, res) {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [leadTrendRows, funnelCounts, countryRows, activeLeadsForOnHand, recentAdmissions] = await Promise.all([
    Lead.aggregate([
      { $match: { deletedAt: null, createdAt: { $gte: thirtyDaysAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
    Promise.all([
      Lead.countDocuments({ deletedAt: null }),
      Lead.countDocuments({ deletedAt: null, status: { $in: Object.keys(LeadPipelineOrder).filter((s) => LeadPipelineOrder[s] >= 3) } }),
      Lead.countDocuments({ deletedAt: null, status: { $in: Object.keys(LeadPipelineOrder).filter((s) => LeadPipelineOrder[s] >= 6) } }),
      Lead.countDocuments({ deletedAt: null, status: { $in: Object.keys(LeadPipelineOrder).filter((s) => LeadPipelineOrder[s] >= 7) } }),
      Lead.countDocuments({ deletedAt: null, status: { $in: ['ENROLLED', 'ALUMNI'] } }),
    ]),
    Application.aggregate([
      { $match: { deletedAt: null, destinationCountry: { $nin: [null, ''] } } },
      { $group: { _id: '$destinationCountry', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    // Full documents, not a narrow .select() — getExitReadiness's required-fields list
    // varies per stage (education cascade fields, visa fields, etc.), so there's no
    // safe small subset; trimming fields here would silently make the gate check see
    // "missing" data that's actually filled in the DB.
    Lead.find({ deletedAt: null, status: { $nin: CLOSED_STATUSES } }),
    Application.find({ deletedAt: null, status: { $in: OFFER_OR_BEYOND } })
      .sort({ updatedAt: -1 })
      .limit(10)
      .populate('lead', 'name leadCode')
      .select('lead destinationCountry targetUniversity status updatedAt'),
  ]);

  const leadTrend = leadTrendRows.map((r) => ({ date: r._id, count: r.count }));
  const [leads, qualified, applications, admissions, enrolments] = funnelCounts;
  const applicationsByCountry = countryRows.map((r) => ({ country: r._id, count: r.count }));

  // "On-hand Cases" — doc 20's own text: "derivable from the existing stage gate."
  // Reuses stageGate.js's own getExitReadiness per active lead (the same function the
  // real transition gate calls) rather than a re-derived proxy. Real perf cost at
  // scale (one gate evaluation per active lead) — acceptable at this app's current
  // size, not solved here; flagged honestly rather than silently accepted.
  const readinessResults = await Promise.all(activeLeadsForOnHand.map((lead) => getExitReadiness(lead)));
  const onHandCases = readinessResults.filter((r) => !r.ready).length;

  return ok(res, {
    leadTrend,
    admissionFunnel: { leads, qualified, applications, admissions, enrolments },
    applicationsByCountry,
    onHandCases,
    recentAdmissions: recentAdmissions.map((a) => ({
      _id: a._id,
      leadName: a.lead?.name,
      leadCode: a.lead?.leadCode,
      destinationCountry: a.destinationCountry,
      targetUniversity: a.targetUniversity,
      status: a.status,
      updatedAt: a.updatedAt,
    })),
  });
}
