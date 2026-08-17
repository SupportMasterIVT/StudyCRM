import { z } from 'zod';
import { PayoutTransactionTypes, TransactionStatuses } from '../../models/Transaction.js';

const TXN_TYPES = ['Advisory_Fee', 'Service_Fee', 'Expected_Commission', 'Commission_Received', 'Refund', 'Other', ...PayoutTransactionTypes];
const PAYEE_TYPES = ['Agent', 'Partner', 'Counsellor'];

export const createTransactionSchema = z.object({
  lead: z.string().min(1),
  txnType: z.enum(TXN_TYPES),
  amountINR: z.number(),
  description: z.string().trim().optional(),
  currency: z.string().trim().optional(),
  status: z.enum(TransactionStatuses).optional(),
  dueDate: z.coerce.date().nullable().optional(),
  paidDate: z.coerce.date().nullable().optional(),
  paymentMode: z.string().trim().optional(),
  invoiceRef: z.string().trim().optional(),
  country: z.string().trim().optional(),
  university: z.string().trim().optional(),
  expectedCommissionINR: z.number().nullable().optional(),
  commissionStatus: z.enum(TransactionStatuses).nullable().optional(),
  commissionReceivedDate: z.coerce.date().nullable().optional(),
  notes: z.string().trim().optional(),
  payeeType: z.enum(PAYEE_TYPES).nullable().optional(),
  payee: z.string().nullable().optional(),
  commissionRate: z.string().nullable().optional(),
}).superRefine((data, ctx) => {
  if (PayoutTransactionTypes.includes(data.txnType) && (!data.payeeType || !data.payee || !data.commissionRate)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Payout transactions require payee type, payee, and commission rate' });
  }
});

export const updateTransactionSchema = z
  .object({
    txnType: z.enum(TXN_TYPES).optional(),
    amountINR: z.number().optional(),
    description: z.string().trim().optional(),
    currency: z.string().trim().optional(),
    status: z.enum(TransactionStatuses).optional(),
    dueDate: z.coerce.date().nullable().optional(),
    paidDate: z.coerce.date().nullable().optional(),
    paymentMode: z.string().trim().optional(),
    invoiceRef: z.string().trim().optional(),
    country: z.string().trim().optional(),
    university: z.string().trim().optional(),
    expectedCommissionINR: z.number().nullable().optional(),
    commissionStatus: z.enum(TransactionStatuses).nullable().optional(),
    commissionReceivedDate: z.coerce.date().nullable().optional(),
    notes: z.string().trim().optional(),
    payeeType: z.enum(PAYEE_TYPES).nullable().optional(),
    payee: z.string().nullable().optional(),
    commissionRate: z.string().nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export const TransactionTypes = TXN_TYPES;
