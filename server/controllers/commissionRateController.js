import CommissionRate from '../models/config/CommissionRate.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

export async function listCommissionRates(req, res) {
  const query = req.query.active === 'false' ? {} : { active: true };
  if (req.query.payeeType) query.payeeType = req.query.payeeType;
  const rates = await CommissionRate.find(query).sort({ payeeType: 1, effectiveFrom: -1 });
  return ok(res, { rates });
}

export async function createCommissionRate(req, res) {
  const rate = await CommissionRate.create(req.body);
  return ok(res, { rate }, 201);
}

export async function updateCommissionRate(req, res, next) {
  const rate = await CommissionRate.findById(req.params.id);
  if (!rate) return next(new ApiError(404, 'Commission rate not found'));
  Object.assign(rate, req.body);
  if (rate.decisionStatus === 'confirmed' && (rate.rateType === 'TBD' || rate.rateValue == null)) {
    return next(new ApiError(400, 'A confirmed rate requires a real rate type and value'));
  }
  if (rate.effectiveTo && rate.effectiveTo < rate.effectiveFrom) return next(new ApiError(400, 'Invalid effective date range'));
  await rate.save();
  return ok(res, { rate });
}
