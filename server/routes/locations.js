import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { addCitySchema } from '../utils/validators/locationValidators.js';
import { listCustomCities, addCustomCity } from '../controllers/locationController.js';

const router = Router();

router.use(requireAuth(['employee']));

router.get('/cities', asyncHandler(listCustomCities));
router.post('/cities', validate(addCitySchema), asyncHandler(addCustomCity));

export default router;
