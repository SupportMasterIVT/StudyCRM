import CustomCity from '../models/CustomCity.js';
import { ok } from '../utils/response.js';

// Only the user-added extras for this state — the frontend already has the static
// state→city list (client/src/constants/indiaLocations.js) and merges the two.
export async function listCustomCities(req, res) {
  const { state } = req.query;
  const query = state ? { state } : {};
  const cities = await CustomCity.find(query).sort({ city: 1 });
  return ok(res, { cities });
}

// Idempotent: adding the same (state, city) twice (case-insensitive) returns the
// existing entry instead of erroring, so a second counselor hitting "Add" for a city
// someone else already added doesn't see a failure.
export async function addCustomCity(req, res) {
  const { state, city } = req.body;
  const cityLower = city.toLowerCase();

  const existing = await CustomCity.findOne({ state, cityLower });
  if (existing) return ok(res, { city: existing, created: false });

  const created = await CustomCity.create({ state, city, createdBy: req.user.id });
  return ok(res, { city: created, created: true }, 201);
}
