const template = (templateCode, channel, stage, name, whenToUse, extra = {}) => ({
  templateCode, channel, stage, name, whenToUse,
  body: extra.body || '',
  variables: ['Name', 'Country', 'University'],
  ...extra,
});

export const commTemplates = [
  template('TPL-01', 'WhatsApp', 'NEW', 'First contact', 'Within 24 hours of lead creation', {
    body: 'Hello {Name}, thank you for connecting with StudyATW. We would be happy to understand your plans for studying in {Country}. When would be a convenient time to speak?',
    decisionStatus: 'confirmed',
    decisionNote: 'ALT-03 governs: first contact within one working day (Mon–Sat).',
  }),
  template('TPL-02', 'Call', 'CONTACTED', 'Discovery call script', 'First meaningful call', { body: 'Confirm {Name}\'s preferred {Country}, course, intake, academic profile, budget, test status, and next action. Summarise agreed actions before ending the call.' }),
  template('TPL-03', 'WhatsApp', 'PROFILED', 'Document request', 'On entering DOCS_COLLECT', { body: 'Hello {Name}, to progress your {Country} application, please share the documents discussed with your counsellor. Send them through the approved secure channel, and let us know if you need help.' }),
  template('TPL-04', 'Email', 'APPLICATION', 'Application submitted', 'After each application submission', { subject: 'Application submitted — {University}', body: 'Hello {Name},\n\nYour application to {University} in {Country} has been submitted. We will keep you updated as its status changes.\n\nRegards,\nStudyATW' }),
  template('TPL-05', 'WhatsApp', 'OFFER', 'Offer received', 'When an offer is logged', { body: 'Great news, {Name}! We have received an offer update from {University}. Your counsellor will review the conditions and next steps with you.' }),
  template('TPL-06', 'WhatsApp', 'VISA_PREP', 'HRDA/Apostille nudge', 'When attestation is required and pending', { body: 'Hello {Name}, your document attestation for {Country} is still pending. Please complete the HRDA/Apostille steps shared by your counsellor so your visa preparation can continue.' }),
  template('TPL-07', 'WhatsApp', 'PRE_DEPARTURE', 'Pre-departure checklist', 'After visa approval', { body: 'Congratulations, {Name}! As you prepare to travel to {Country}, please review your accommodation, travel, forex, insurance, and arrival checklist with your counsellor.' }),
  template('TPL-08', 'WhatsApp', 'ALUMNI', 'Referral ask', '30 to 90 days after enrollment', { body: 'Hello {Name}, we hope your journey at {University} is going well. If someone you know is planning to study abroad, you are welcome to introduce them to StudyATW.', requiresMarketingConsent: true }),
];
