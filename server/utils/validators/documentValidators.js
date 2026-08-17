import { z } from 'zod';
import { DocumentCategories } from '../../models/Document.js';

const categoryEnum = z.enum(DocumentCategories);

// Multipart form fields arrive as strings — categories is a comma-separated list
// (e.g. "canada,engineering") that the controller splits into an array, and staffOnly
// is the literal string 'true'/'false' sent by the upload form.
const staffOnlyField = z.string().optional().transform((v) => v === 'true');

export const uploadDocumentSchema = z.object({
  title: z.string().min(1),
  description: z.string().trim().optional(),
  category: categoryEnum,
  categories: z.string().trim().optional(),
  staffOnly: staffOnlyField,
});

// Bulk upload has no `title` — each file's title is auto-derived from its filename.
export const bulkUploadDocumentSchema = z.object({
  category: categoryEnum,
  categories: z.string().trim().optional(),
  staffOnly: staffOnlyField,
});

export const updateDocumentMetaSchema = z
  .object({
    title: z.string().min(1).optional(),
    description: z.string().trim().optional(),
    category: categoryEnum.optional(),
    categories: z.array(z.string().trim()).optional(),
    // Real JSON body (not multipart) on this endpoint, so a real boolean, not the
    // string-coerced staffOnlyField above.
    staffOnly: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, { message: 'No fields to update' });

export function parseCategories(categoriesField) {
  if (!categoriesField) return [];
  return categoriesField
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
}
