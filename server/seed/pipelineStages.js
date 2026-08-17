const stage = (order, code, name, allowedNextStages, requiredFieldsToExit, requiredDocsToExit, maxDays, slaAlertDays, ownerRole, extra = {}) => ({
  order, code, name, allowedNextStages, requiredFieldsToExit, requiredDocsToExit,
  maxDays, slaAlertDays, ownerRole, ...extra,
});

export const pipelineStages = [
  stage(1, 'NEW', 'New Lead', ['CONTACTED', 'LOST'], ['assignedTo', 'nextAction'], [], 1, 1, 'Duty / Assigned'),
  stage(2, 'CONTACTED', 'Contacted', ['PROFILED', 'LOST'], ['targetCountry1', 'targetCourseLevel'], [], 3, 2, 'Counsellor'),
  stage(3, 'PROFILED', 'Profiled', ['DOCS_COLLECT', 'LOST'], ['highestQualification', 'passingYear', 'budgetRange', 'targetIntake'], [], 5, 3, 'Counsellor'),
  stage(4, 'DOCS_COLLECT', 'Documents Collection', ['SHORTLIST', 'LOST'], [], ['country_core'], 10, 5, 'Counsellor'),
  stage(5, 'SHORTLIST', 'University Shortlist', ['APPLICATION', 'LOST'], ['shortlist'], ['sop_if_required'], 7, 4, 'Counsellor'),
  stage(6, 'APPLICATION', 'Applications in Progress', ['OFFER', 'LOST'], ['submittedApplication'], ['application_documents'], 21, 10, 'Counsellor'),
  stage(7, 'OFFER', 'Offer Received', ['ACCEPT_DEPOSIT', 'LOST'], ['offerOnFile'], ['offer_letter'], 14, 7, 'Counsellor'),
  stage(8, 'ACCEPT_DEPOSIT', 'Offer Accepted + Deposit', ['VISA_PREP', 'LOST'], ['depositProof'], ['deposit_receipt'], 10, 5, 'Counsellor'),
  stage(9, 'VISA_PREP', 'Visa Documentation', ['VISA_FILED', 'LOST'], ['visaForm', 'financials'], ['visa_checklist'], 21, 10, 'Counsellor'),
  stage(10, 'VISA_FILED', 'Visa Applied', ['VISA_RESULT', 'LOST'], ['visaReceipt'], ['submission_proof'], 30, 15, 'Counsellor'),
  stage(11, 'VISA_RESULT', 'Visa Decision', ['PRE_DEPARTURE', 'LOST'], ['visaResult'], ['visa_result'], 7, 3, 'Counsellor'),
  stage(12, 'PRE_DEPARTURE', 'Pre-Departure', ['ENROLLED', 'LOST'], ['travelPlan', 'housingPlan', 'forexPlan'], ['ticket_or_housing'], 14, 7, 'Counsellor'),
  stage(13, 'ENROLLED', 'Enrolled / Flown', ['ALUMNI'], ['enrollmentConfirmation'], ['enrollment_letter'], 0, 0, 'Counsellor'),
  stage(14, 'ALUMNI', 'Alumni', [], [], [], 0, 0, 'Counsellor', { terminal: true }),
  stage(15, 'LOST', 'Lost / Closed', ['NEW'], ['lostReason'], [], 0, 0, 'Counsellor + Manager', {
    decisionStatus: 'pending',
    decisionNote: 'Confirm whether an On Hold/Nurture stage is required and approve manager-only reopen behavior.',
  }),
  stage(16, 'MERGED', 'Merged Duplicate', [], ['duplicateOfLeadId'], [], 0, 0, 'System / Manager', { terminal: true }),
];
