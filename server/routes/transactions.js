import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { createTransactionSchema, updateTransactionSchema } from '../utils/validators/transactionValidators.js';
import { createCommissionRateSchema, updateCommissionRateSchema } from '../utils/validators/commissionRateValidators.js';
import { createCommissionRate, listCommissionRates, updateCommissionRate } from '../controllers/commissionRateController.js';
import {
  listTransactions,
  getTransaction,
  createTransaction,
  updateTransaction,
  getCashflowSummary,
  getPayoutSummary,
  listPayoutPayees,
  getRevenueBySource,
} from '../controllers/transactionController.js';

const router = Router();

// canSeeAll-gated, same convention as Reports/Alerts — org-wide financial visibility,
// not a per-lead concern any counsellor owns. Confirmed with the user (2026-08-03):
// logging a transaction is also canSeeAll-only, not opened up to every counsellor.
router.use(requireAuth(['employee']), requirePermission('canSeeAll'));

router.get('/summary', asyncHandler(getCashflowSummary));
router.get('/revenue-by-source', asyncHandler(getRevenueBySource));
router.get('/payout-summary', asyncHandler(getPayoutSummary));
router.get('/commission-rates', asyncHandler(listCommissionRates));
router.get('/payees', asyncHandler(listPayoutPayees));
router.post('/commission-rates', requirePermission('canEditConfig'), validate(createCommissionRateSchema), asyncHandler(createCommissionRate));
router.patch('/commission-rates/:id', requirePermission('canEditConfig'), validate(updateCommissionRateSchema), asyncHandler(updateCommissionRate));
router.get('/', asyncHandler(listTransactions));
router.post('/', validate(createTransactionSchema), asyncHandler(createTransaction));
router.get('/:id', asyncHandler(getTransaction));
router.patch('/:id', validate(updateTransactionSchema), asyncHandler(updateTransaction));

export default router;
