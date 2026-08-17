// Mirrors server/models/Lead.js's ACQUISITION_SOURCES enum — labels + a fixed palette
// for the Admin dashboard's Lead Source Breakdown panel.
export const ACQUISITION_SOURCE_LABELS = {
  BTL_Society: 'BTL Society',
  BTL_School: 'BTL School',
  BTL_Corporate: 'BTL Corporate',
  Digital_Meta: 'Digital Meta',
  Digital_Google: 'Digital Google',
  Digital_SEO: 'Digital SEO',
  Referral: 'Referral',
  WalkIn: 'Walk-In',
  PhoneIn: 'Phone-In',
  IEPL_Transfer: 'IEPL Transfer',
  Other: 'Other',
};

export const ACQUISITION_SOURCE_COLORS = {
  BTL_Society: '#2563EB',
  BTL_School: '#0EA5E9',
  BTL_Corporate: '#0D9488',
  Digital_Meta: '#7C3AED',
  Digital_Google: '#DB2777',
  Digital_SEO: '#F59E0B',
  Referral: '#059669',
  WalkIn: '#EA580C',
  PhoneIn: '#D97706',
  IEPL_Transfer: '#6366F1',
  Other: '#6B7280',
};
