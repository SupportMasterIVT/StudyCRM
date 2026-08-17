import CommTemplate from '../models/config/CommTemplate.js';
import Lead from '../models/Lead.js';
import ActivityLog from '../models/ActivityLog.js';
import { isMailerConfigured, sendMail } from '../config/mailer.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ok } from '../utils/response.js';
import { renderTemplate, templateValues } from '../services/communicationTemplateService.js';

async function accessibleLead(req, id) {
  const query = { _id: id, deletedAt: null };
  if (!req.user.canSeeAll) query.assignedTo = req.user.id;
  return Lead.findOne(query);
}
export async function listCommTemplates(req, res) {
  const query = { active: true };
  if (req.query.channel) query.channel = req.query.channel;
  if (req.query.stage) query.stage = req.query.stage;
  return ok(res, { templates: await CommTemplate.find(query).sort({ templateCode: 1 }) });
}
export async function updateCommTemplate(req, res, next) {
  const template = await CommTemplate.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!template) return next(new ApiError(404, 'Communication template not found'));
  return ok(res, { template });
}
export async function previewCommTemplate(req, res, next) {
  const [template, lead] = await Promise.all([CommTemplate.findById(req.params.id), accessibleLead(req, req.body.leadId)]);
  if (!template?.active) return next(new ApiError(404, 'Communication template not found'));
  if (!lead) return next(new ApiError(404, 'Lead not found'));
  const values = templateValues(lead, req.body.university);
  return ok(res, { subject: renderTemplate(req.body.subject ?? template.subject, values), body: renderTemplate(req.body.body ?? template.body, values), channel: template.channel, consent: { dataProcessing: lead.consentDataProcessing, marketing: lead.consentMarketing } });
}
export async function sendCommTemplate(req, res, next) {
  const [template, lead] = await Promise.all([CommTemplate.findById(req.params.id), accessibleLead(req, req.body.leadId)]);
  if (!template?.active) return next(new ApiError(404, 'Communication template not found'));
  if (!lead) return next(new ApiError(404, 'Lead not found'));
  if (!lead.consentDataProcessing) return next(new ApiError(400, 'Data-processing consent is required before contacting this lead'));
  if (template.requiresMarketingConsent && !lead.consentMarketing) return next(new ApiError(400, 'Marketing consent is required for this template'));
  const values = templateValues(lead, req.body.university);
  const subject = renderTemplate(req.body.subject ?? template.subject, values);
  const body = renderTemplate(req.body.body, values);
  let delivery = 'logged';
  if (template.channel === 'Email') {
    if (!lead.email) return next(new ApiError(400, 'Lead has no email address'));
    if (!isMailerConfigured()) return next(new ApiError(503, 'Email delivery is not configured'));
    await sendMail({ to: lead.email, subject: subject || template.name, text: body });
    delivery = 'sent';
  }
  await ActivityLog.create({ entityType: 'Lead', entityId: lead._id, action: 'template_communication', activityType: template.channel, channel: template.channel, performedBy: req.user.id, subject: subject || template.name, stageAtTime: lead.status, meta: { templateCode: template.templateCode, templateName: template.name, body, delivery } });
  return ok(res, { sent: true, delivery });
}
