import { Router } from 'express';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import {
  getMyDashboard,
  listStudents,
  updateStudentStatus,
  getMyProfile,
  updateMyProfile,
  getMyConsentHistory,
  updateMyConsent,
  changeMyPassword,
  getMyApplications,
  getMyActivity,
  getMyDocuments,
  uploadMyDocument,
} from '../controllers/studentController.js';
import {
  updateStudentStatusSchema,
  updateMyProfileSchema,
  updateMyConsentSchema,
  changeMyPasswordSchema,
  uploadMyDocumentSchema,
} from '../utils/validators/studentValidators.js';

const router = Router();

// Chunk 30a — this router now serves both the student's own dashboard (student auth)
// and the admin Student Management page (employee auth, canSeeAll). A blanket
// router.use(requireAuth(['student'])) would 403 the admin routes below, so auth is
// applied per-route instead.
router.get('/me/dashboard', requireAuth(['student']), asyncHandler(getMyDashboard));

// Chunk 31 — self-service profile, consent, and password management.
router.get('/me/profile', requireAuth(['student']), asyncHandler(getMyProfile));
router.patch('/me/profile', requireAuth(['student']), validate(updateMyProfileSchema), asyncHandler(updateMyProfile));
router.get('/me/consent-history', requireAuth(['student']), asyncHandler(getMyConsentHistory));
router.patch('/me/consent', requireAuth(['student']), validate(updateMyConsentSchema), asyncHandler(updateMyConsent));
router.patch('/me/password', requireAuth(['student']), validate(changeMyPasswordSchema), asyncHandler(changeMyPassword));

// Chunk 32 — read-only application status/university/course/intake and a
// student-safe activity summary.
router.get('/me/applications', requireAuth(['student']), asyncHandler(getMyApplications));
router.get('/me/activity', requireAuth(['student']), asyncHandler(getMyActivity));

// Chunk 33 — student's own application documents (LeadDocument), distinct from the
// shared Document brochure library's separate route. Upload always lands the document
// at status 'Received' — verify/reject/waive stays exclusively counselor-driven via
// the existing employee route.
router.get('/me/documents', requireAuth(['student']), asyncHandler(getMyDocuments));
router.post(
  '/me/documents',
  requireAuth(['student']),
  upload.single('file'),
  validate(uploadMyDocumentSchema),
  asyncHandler(uploadMyDocument)
);

router.get('/', requireAuth(['employee']), requirePermission('canSeeAll'), asyncHandler(listStudents));
router.patch(
  '/:id',
  requireAuth(['employee']),
  requirePermission('canSeeAll'),
  validate(updateStudentStatusSchema),
  asyncHandler(updateStudentStatus)
);

export default router;
