import { ZipArchive } from 'archiver';
import Document from '../models/Document.js';
import Student from '../models/Student.js';
import { isCloudinaryConfigured, uploadBufferToCloudinary } from '../config/cloudinary.js';
import { resourceTypeFor, buildFilename, fileExtension } from '../utils/cloudinaryFile.js';
import { parseCategories } from '../utils/validators/documentValidators.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';

// Employees see the whole library; a student only sees documents that are either
// untagged (visible to all) or match one of their declared interests
// (05_UI_CONTEXT.md / 01_PROJECT_OVERVIEW.md "targeted by category" decision).
// `?category=` filters the fixed document-type tabs (brochure/ppts/etc.) for BOTH
// roles — a student's interest-based visibility still applies underneath it, this is
// an additional narrowing, never a bypass.
async function scopedDocumentQuery(req) {
  let query = { deletedAt: null };

  if (req.user.type === 'student') {
    const student = await Student.findById(req.user.id);
    query = {
      ...query,
      // Hard override -- excluded regardless of categories/interests matching below.
      staffOnly: { $ne: true },
      $or: [{ categories: { $size: 0 } }, { categories: { $in: student?.interests || [] } }],
    };
  }

  if (req.query.category) query.category = req.query.category;
  return query;
}

export async function listDocuments(req, res) {
  const query = await scopedDocumentQuery(req);
  const documents = await Document.find(query).sort({ createdAt: -1 }).populate('uploadedBy', 'name');
  return ok(res, { documents });
}

export async function uploadDocument(req, res, next) {
  if (!isCloudinaryConfigured()) {
    return next(new ApiError(500, 'Document storage is not configured (missing Cloudinary env vars)'));
  }
  if (!req.file) {
    return next(new ApiError(400, 'A file is required'));
  }

  const { title, description, category, staffOnly } = req.body;
  const categories = parseCategories(req.body.categories);

  const resourceType = resourceTypeFor(req.file.mimetype);
  const result = await uploadBufferToCloudinary(req.file.buffer, {
    folder: 'studyatw-crm/documents',
    filename: buildFilename(req.file.originalname, resourceType),
    resourceType,
  });

  const document = await Document.create({
    title,
    description,
    category,
    categories,
    staffOnly,
    fileUrl: result.secure_url,
    fileKey: result.public_id,
    fileFormat: result.format || fileExtension(req.file.originalname),
    uploadedBy: req.user.id,
  });

  return ok(res, { document }, 201);
}

export async function replaceDocumentFile(req, res, next) {
  if (!isCloudinaryConfigured()) {
    return next(new ApiError(500, 'Document storage is not configured (missing Cloudinary env vars)'));
  }
  if (!req.file) {
    return next(new ApiError(400, 'A file is required'));
  }

  const document = await Document.findOne({ _id: req.params.id, deletedAt: null });
  if (!document) return next(new ApiError(404, 'Document not found'));

  const resourceType = resourceTypeFor(req.file.mimetype);
  const result = await uploadBufferToCloudinary(req.file.buffer, {
    folder: 'studyatw-crm/documents',
    filename: buildFilename(req.file.originalname, resourceType),
    resourceType,
  });

  document.fileUrl = result.secure_url;
  document.fileKey = result.public_id;
  document.fileFormat = result.format || fileExtension(req.file.originalname);
  await document.save();

  return ok(res, { document });
}

// Uploads every file in the batch under one shared category/categories. Each file is
// independent — one bad file (e.g. Cloudinary rejects it) doesn't fail the whole batch,
// same "report partial success explicitly" principle as CSV lead import.
export async function bulkUploadDocuments(req, res, next) {
  if (!isCloudinaryConfigured()) {
    return next(new ApiError(500, 'Document storage is not configured (missing Cloudinary env vars)'));
  }
  if (!req.files || req.files.length === 0) {
    return next(new ApiError(400, 'At least one file is required'));
  }

  const { category, staffOnly } = req.body;
  const categories = parseCategories(req.body.categories);

  const created = [];
  const failed = [];

  for (const file of req.files) {
    try {
      const resourceType = resourceTypeFor(file.mimetype);
      const result = await uploadBufferToCloudinary(file.buffer, {
        folder: 'studyatw-crm/documents',
        filename: buildFilename(file.originalname, resourceType),
        resourceType,
      });

      const document = await Document.create({
        title: file.originalname.replace(/\.[^/.]+$/, ''),
        category,
        categories,
        staffOnly,
        fileUrl: result.secure_url,
        fileKey: result.public_id,
        fileFormat: result.format || fileExtension(file.originalname),
        uploadedBy: req.user.id,
      });

      created.push(document);
    } catch (err) {
      failed.push({ filename: file.originalname, error: err.message || 'Upload failed' });
    }
  }

  return ok(res, { created, failed }, 201);
}

const OBJECT_ID_RE = /^[0-9a-fA-F]{24}$/;

// Zips documents the requester can see and streams the zip directly to the response —
// same visibility scoping as listDocuments (student interest filter still applies), so
// a student can never download a document outside their scope. Accepts either
// `?category=` (download everything in a tab) or `?ids=` (download an explicit
// selection made in the UI) — `ids` narrows scopedDocumentQuery's result with an
// additional `_id` filter rather than bypassing it, so selection can never smuggle in a
// document the requester couldn't already see via listDocuments.
export async function bulkDownloadDocuments(req, res, next) {
  const idList = req.query.ids
    ? req.query.ids.split(',').map((id) => id.trim()).filter((id) => OBJECT_ID_RE.test(id))
    : null;

  if (!req.query.category && !idList) {
    return next(new ApiError(400, 'A category or a list of document ids is required'));
  }
  if (idList && idList.length === 0) {
    return next(new ApiError(400, 'No valid document ids were provided'));
  }

  const query = await scopedDocumentQuery(req);
  if (idList) query._id = { $in: idList };
  const documents = await Document.find(query);

  if (documents.length === 0) {
    return next(new ApiError(404, 'No documents found to download'));
  }

  const zipName = req.query.category ? `${req.query.category}.zip` : 'documents.zip';
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${zipName}"`);

  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on('error', (err) => next(err));
  archive.pipe(res);

  for (const doc of documents) {
    const response = await fetch(doc.fileUrl);
    if (!response.ok) continue;
    const buffer = Buffer.from(await response.arrayBuffer());
    const extension = doc.fileFormat ? `.${doc.fileFormat}` : '';
    const safeName = doc.title.replace(/[/\\?%*:|"<>]/g, '_');
    archive.append(buffer, { name: `${safeName}-${doc._id}${extension}` });
  }

  await archive.finalize();
}

export async function updateDocumentMeta(req, res, next) {
  const document = await Document.findOne({ _id: req.params.id, deletedAt: null });
  if (!document) return next(new ApiError(404, 'Document not found'));

  Object.assign(document, req.body);
  await document.save();

  return ok(res, { document });
}

export async function deleteDocument(req, res, next) {
  const document = await Document.findOne({ _id: req.params.id, deletedAt: null });
  if (!document) return next(new ApiError(404, 'Document not found'));

  document.deletedAt = new Date();
  await document.save();

  return ok(res, { document });
}
