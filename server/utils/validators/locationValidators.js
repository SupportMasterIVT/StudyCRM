import { z } from 'zod';

export const addCitySchema = z.object({
  state: z.string().trim().min(1),
  city: z.string().trim().min(1),
});
