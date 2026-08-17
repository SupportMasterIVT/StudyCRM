const TOKEN_PATTERN = /\{(Name|Country|University)\}/g;
export function renderTemplate(text, values) {
  return String(text || '').replace(TOKEN_PATTERN, (_, key) => values[key] || '');
}
export function templateValues(lead, university = '') {
  return { Name: lead.name || '', Country: lead.targetCountry1 || lead.enrolledCountry || '', University: university || lead.enrolledUniversity || '' };
}
