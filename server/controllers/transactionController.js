import Transaction from '../models/Transaction.js';
import ActivityLog from '../models/ActivityLog.js';
import CommissionRate from '../models/config/CommissionRate.js';
import Counselor from '../models/Counselor.js';
import { PayoutTransactionTypes } from '../models/Transaction.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Chunk 23 — the whole route is canSeeAll-gated (routes/transactions.js), same
// convention as Reports/Alerts, confirmed with the user rather than assumed. No per-row
// scoping needed here — every visible transaction is already org-wide by design.

export async function listTransactions(req, res) {
  const { status, txnType, lead, payee, payeeType, dueBefore, dueAfter, page = 1, limit = 25 } = req.query;
  const query = { deletedAt: null };
  if (status) query.status = status;
  if (txnType) query.txnType = txnType;
  if (lead) query.lead = lead;
  if (payee) query.payee = payee;
  if (payeeType) query.payeeType = payeeType;
  if (dueBefore || dueAfter) {
    query.dueDate = {};
    if (dueBefore) query.dueDate.$lte = new Date(dueBefore);
    if (dueAfter) query.dueDate.$gte = new Date(dueAfter);
  }

  const pageNum = Math.max(1, Number(page));
  const limitNum = Math.min(100, Math.max(1, Number(limit)));

  const [transactions, total] = await Promise.all([
    Transaction.find(query)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum)
      .populate('lead', 'name email phone leadCode')
      .populate('owner', 'name email')
      .populate('payee', 'name email role orgName'),
    Transaction.countDocuments(query),
  ]);

  return ok(res, { transactions, total, page: pageNum, limit: limitNum });
}

export async function getTransaction(req, res, next) {
  const transaction = await Transaction.findOne({ _id: req.params.id, deletedAt: null })
    .populate('lead', 'name email phone leadCode')
    .populate('owner', 'name email')
    .populate('payee', 'name email role orgName')
    .populate('commissionRate');
  if (!transaction) return next(new ApiError(404, 'Transaction not found'));
  return ok(res, { transaction });
}

export async function createTransaction(req, res) {
  const payload = await validateAndSnapshotPayout(req.body);
  if (PayoutTransactionTypes.includes(payload.txnType) && (payload.status || 'Pending') !== 'Pending') {
    throw new ApiError(400, 'A payout must be created as Pending, then approved before it can be paid');
  }
  const transaction = await Transaction.create({ ...payload, owner: req.user.id });

  await ActivityLog.create({
    entityType: 'Transaction',
    entityId: transaction._id,
    action: 'created',
    // No dedicated Transaction taxonomy in the blueprint's Activity_Type enum — same
    // honest catch-all Chunk 22 used for Application.
    activityType: 'Note',
    performedBy: req.user.id,
    subject: `${transaction.txnType} logged (₹${transaction.amountINR})`,
    meta: { lead: transaction.lead, txnType: transaction.txnType, amountINR: transaction.amountINR },
  });

  return ok(res, { transaction }, 201);
}

export async function updateTransaction(req, res, next) {
  const transaction = await Transaction.findOne({ _id: req.params.id, deletedAt: null });
  if (!transaction) return next(new ApiError(404, 'Transaction not found'));

  const nextValues = { ...transaction.toObject(), ...req.body };
  const payload = await validateAndSnapshotPayout(nextValues, transaction);
  if (PayoutTransactionTypes.includes(payload.txnType)) {
    const allowed = { Pending: ['Pending', 'Approved', 'Cancelled'], Approved: ['Approved', 'Paid', 'Cancelled'], Paid: ['Paid'], Cancelled: ['Cancelled'] };
    if (!(allowed[transaction.status] || []).includes(payload.status)) {
      throw new ApiError(400, `Invalid payout transition: ${transaction.status} to ${payload.status}`);
    }
    if (payload.status === 'Paid' && !payload.paidDate) throw new ApiError(400, 'Paid date is required when marking a payout Paid');
  }
  Object.assign(transaction, req.body, PayoutTransactionTypes.includes(payload.txnType) ? {
    payeeType: payload.payeeType,
    payee: payload.payee,
    commissionRate: payload.commissionRate,
    rateSnapshot: payload.rateSnapshot,
  } : {});
  await transaction.save();

  await ActivityLog.create({
    entityType: 'Transaction',
    entityId: transaction._id,
    action: 'updated',
    activityType: 'Note',
    performedBy: req.user.id,
    meta: req.body,
  });

  return ok(res, { transaction });
}

async function validateAndSnapshotPayout(payload, existing = null) {
  if (!PayoutTransactionTypes.includes(payload.txnType)) return payload;

  const sameRateBasis = existing
    && String(existing.commissionRate || '') === String(payload.commissionRate || '')
    && String(existing.payee || '') === String(payload.payee || '')
    && existing.payeeType === payload.payeeType
    && existing.txnType === payload.txnType
    && String(existing.dueDate || '') === String(payload.dueDate || '');
  if (sameRateBasis && existing.rateSnapshot?.rateType) {
    return { ...payload, rateSnapshot: existing.rateSnapshot.toObject() };
  }

  const expectedPayeeType = payload.txnType === 'Agent_Commission_Payable'
    ? 'Agent' : payload.txnType === 'Partner_Commission_Payable' ? 'Partner' : 'Counsellor';
  if (payload.payeeType !== expectedPayeeType) throw new ApiError(400, `Payee type must be ${expectedPayeeType}`);

  const [payee, rate] = await Promise.all([
    Counselor.findOne({ _id: payload.payee, deletedAt: null, isActive: true }),
    CommissionRate.findById(payload.commissionRate),
  ]);
  if (!payee) throw new ApiError(400, 'Payee not found or inactive');
  const roleMatches = expectedPayeeType === 'Agent' ? payee.role === 'agent'
    : expectedPayeeType === 'Partner' ? payee.role === 'partner'
      : ['counsellor', 'counsellor_btl'].includes(payee.role);
  if (!roleMatches) throw new ApiError(400, 'Payee account role does not match payee type');
  if (!rate || !rate.active || rate.payeeType !== expectedPayeeType) throw new ApiError(400, 'Matching commission rate not found');

  const transactionDate = new Date(payload.dueDate || payload.paidDate || Date.now());
  if (rate.effectiveFrom > transactionDate || (rate.effectiveTo && rate.effectiveTo < transactionDate)) {
    throw new ApiError(400, 'Commission rate is not effective on the transaction date');
  }
  if (rate.decisionStatus !== 'confirmed' || rate.rateValue == null) {
    throw new ApiError(400, 'This commission rate is still [TBD]; real payouts cannot be recorded yet');
  }
  return {
    ...payload,
    rateSnapshot: {
      rateType: rate.rateType,
      rateValue: rate.rateValue,
      triggerEvent: rate.triggerEvent,
      effectiveFrom: rate.effectiveFrom,
      effectiveTo: rate.effectiveTo,
    },
  };
}

export async function getPayoutSummary(req, res) {
  const match = { deletedAt: null, txnType: { $in: PayoutTransactionTypes } };
  if (req.query.payee) match.payee = new Transaction.db.base.Types.ObjectId(req.query.payee);
  const rows = await Transaction.aggregate([
    { $match: match },
    { $group: { _id: { payee: '$payee', payeeType: '$payeeType' }, payable: { $sum: { $cond: [{ $eq: ['$status', 'Pending'] }, '$amountINR', 0] } }, approved: { $sum: { $cond: [{ $eq: ['$status', 'Approved'] }, '$amountINR', 0] } }, paid: { $sum: { $cond: [{ $eq: ['$status', 'Paid'] }, '$amountINR', 0] } } } },
    { $lookup: { from: 'counselors', localField: '_id.payee', foreignField: '_id', as: 'payee' } },
    { $unwind: '$payee' },
    { $project: { _id: 0, payee: { _id: '$payee._id', name: '$payee.name', role: '$payee.role', orgName: '$payee.orgName' }, payeeType: '$_id.payeeType', payable: 1, approved: 1, paid: 1 } },
  ]);
  return ok(res, { payees: rows });
}

export async function listPayoutPayees(req, res) {
  const payees = await Counselor.find({
    deletedAt: null,
    isActive: true,
    role: { $in: ['agent', 'partner', 'counsellor', 'counsellor_btl'] },
  }).select('name email role orgName').sort({ name: 1 });
  return ok(res, { payees });
}

// Chunk 23's "cash-flow reporting" bullet — the blueprint's own framing: the point of
// this module is the timing gap between money collected early (advisory/service fees)
// and commission realised late (post-enrolment). Surfaced generically per-type rather
// than a bespoke "timing gap" metric, so the frontend can present it either way.
const EXPECTED_STATUSES = ['Pending', 'Partial', 'Expected'];
const RECEIVED_STATUSES = ['Paid', 'Received'];

export async function getCashflowSummary(req, res) {
  const rows = await Transaction.aggregate([
    { $match: { deletedAt: null } },
    {
      $group: {
        _id: '$txnType',
        expected: { $sum: { $cond: [{ $in: ['$status', EXPECTED_STATUSES] }, '$amountINR', 0] } },
        received: { $sum: { $cond: [{ $in: ['$status', RECEIVED_STATUSES] }, '$amountINR', 0] } },
        expectedCount: { $sum: { $cond: [{ $in: ['$status', EXPECTED_STATUSES] }, 1, 0] } },
        receivedCount: { $sum: { $cond: [{ $in: ['$status', RECEIVED_STATUSES] }, 1, 0] } },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const byType = rows.map((r) => ({
    txnType: r._id,
    expected: r.expected,
    received: r.received,
    expectedCount: r.expectedCount,
    receivedCount: r.receivedCount,
  }));

  const totalExpected = byType.reduce((sum, r) => sum + r.expected, 0);
  const totalReceived = byType.reduce((sum, r) => sum + r.received, 0);

  return ok(res, { totalExpected, totalReceived, byType });
}

// Chunk 28a — Admin BA Dashboard's "Revenue by Source" panel. Realized revenue only
// (Paid/Received, not merely Expected) — genuine money in, not a forecast — grouped by
// the lead's acquisitionSource. Payout types excluded: this is money coming IN, not the
// opposite-direction payables getPayoutSummary above already covers.
export async function getRevenueBySource(req, res) {
  const rows = await Transaction.aggregate([
    {
      $match: {
        deletedAt: null,
        txnType: { $nin: PayoutTransactionTypes },
        status: { $in: ['Paid', 'Received'] },
      },
    },
    { $lookup: { from: 'leads', localField: 'lead', foreignField: '_id', as: 'leadDoc' } },
    { $unwind: '$leadDoc' },
    {
      $group: {
        // acquisitionSource defaults to '' (not required outside manual intake, Chunk
        // 2/4) — $ifNull alone only catches null/missing, not an empty string, so an
        // explicit $cond is needed to bucket both under the same honest "Unknown".
        _id: {
          $cond: [{ $in: ['$leadDoc.acquisitionSource', [null, '']] }, 'Unknown', '$leadDoc.acquisitionSource'],
        },
        amount: { $sum: '$amountINR' },
        count: { $sum: 1 },
      },
    },
    { $sort: { amount: -1 } },
  ]);

  const bySource = rows.map((r) => ({ source: r._id, amount: r.amount, count: r.count }));
  const total = bySource.reduce((sum, r) => sum + r.amount, 0);

  return ok(res, { bySource, total });
}
