import mongoose from 'mongoose';

const DOCUMENT_CATEGORIES = ['brochure', 'ppts', 'trainings_and_forms', 'counselling_sheet', 'expenses', 'others'];

const documentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    fileUrl: { type: String, required: true },
    fileKey: { type: String, required: true },
    // Cloudinary's detected format (e.g. "pdf", "pptx") — the upload public_id has no
    // extension, so this is what gives zip-download entries a usable filename.
    fileFormat: { type: String, trim: true, default: '' },
    // Fixed document-type classification, used for the filter tabs + bulk upload/download.
    // Deliberately separate from `categories` below — that field drives student-interest
    // targeting and stays untouched by this.
    category: { type: String, enum: DOCUMENT_CATEGORIES, required: true },
    // Country/program tags used to target students by `Student.interests`. Empty array =
    // visible to all students, per the "targeted by category" decision.
    categories: [{ type: String, trim: true }],
    // Hard override, independent of `categories` -- when true, never visible to any
    // student regardless of tags. Added for internal-only material (e.g. Counselling
    // Sheet) that shouldn't rely on categories/Student.interests tag-matching, which
    // is free-text/unvalidated and, separately, not reliably populated on students today.
    staffOnly: { type: Boolean, default: false },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Counselor', required: true },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

documentSchema.index({ categories: 1 });
documentSchema.index({ category: 1 });

export const DocumentCategories = DOCUMENT_CATEGORIES;
export default mongoose.model('Document', documentSchema);
