import mongoose from 'mongoose';

// 16_BLUEPRINT_MODULES.md "Fees & revenue" / 11_BLUEPRINT_DATA_MODEL.md
// "Transaction — 16_Fees_Revenue" (Chunk 23). Cash-flow *timing* visibility only — not an
// accounting-software replacement, per the blueprint's own explicit framing.
//
// Payee_Type/Payee_ID and the 3 *_Commission_Payable Txn_Type values (Agent/Partner
// commission, Counsellor incentive — money StudyATW pays OUT) are Chunk 23a's job,
// blocked on real commission rates from the business. Deliberately not built here.
const STATUS_VALUES = ['Pending', 'Approved', 'Partial', 'Paid', 'Waived', 'Expected', 'Received', 'Cancelled'];
const PAYOUT_TYPES = ['Agent_Commission_Payable', 'Partner_Commission_Payable', 'Counsellor_Incentive_Payable'];

const transactionSchema = new mongoose.Schema(
  {
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', required: true },
    txnType: {
      type: String,
      enum: ['Advisory_Fee', 'Service_Fee', 'Expected_Commission', 'Commission_Received', 'Refund', 'Other', ...PAYOUT_TYPES],
      required: true,
    },
    description: { type: String, trim: true, default: '' },
    amountINR: { type: Number, required: true },
    currency: { type: String, trim: true, default: 'INR' },
    status: { type: String, enum: STATUS_VALUES, default: 'Pending' },
    dueDate: { type: Date, default: null },
    paidDate: { type: Date, default: null },
    paymentMode: { type: String, trim: true, default: '' },
    invoiceRef: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: '' },
    university: { type: String, trim: true, default: '' },
    // The blueprint's own sheet carries these as separate columns alongside
    // amountINR/status/paidDate above, with visible overlap in meaning for a row whose
    // txnType is already Expected_Commission/Commission_Received. Kept as their own
    // fields exactly as named rather than silently merged — an unresolved blueprint
    // ambiguity, not a decision made here.
    expectedCommissionINR: { type: Number, default: null },
    commissionStatus: { type: String, enum: [...STATUS_VALUES, null], default: null },
    commissionReceivedDate: { type: Date, default: null },
    payeeType: { type: String, enum: ['Agent', 'Partner', 'Counsellor', null], default: null },
    payee: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    commissionRate: { type: mongoose.Schema.Types.ObjectId, ref: 'CommissionRate', default: null },
    rateSnapshot: {
      rateType: { type: String, default: null },
      rateValue: { type: Number, default: null },
      triggerEvent: { type: String, default: null },
      effectiveFrom: { type: Date, default: null },
      effectiveTo: { type: Date, default: null },
    },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', default: null },
    notes: { type: String, trim: true, default: '' },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

transactionSchema.index({ lead: 1 });
transactionSchema.index({ status: 1 });
transactionSchema.index({ txnType: 1 });
transactionSchema.index({ payeeType: 1, payee: 1, status: 1 });

export const TransactionStatuses = STATUS_VALUES;
export const PayoutTransactionTypes = PAYOUT_TYPES;
export default mongoose.model('Transaction', transactionSchema);
