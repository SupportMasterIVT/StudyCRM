const factor = (factorCode, factorName, condition, points, maxPoints, evaluationMode = 'event') => ({
  factorCode, factor: factorName, condition, points, maxPoints, evaluationMode,
});

export const scoringFactors = [
  factor('SCORE-SOURCE-01', 'Source quality', 'BTL_Society, BTL_Corporate, or Referral', 15, 15),
  factor('SCORE-SOURCE-02', 'Source quality', 'BTL_School or WalkIn', 12, 15),
  factor('SCORE-SOURCE-03', 'Source quality', 'Digital form complete', 8, 15),
  factor('SCORE-SOURCE-04', 'Source quality', 'Digital partial or Other', 4, 15),
  factor('SCORE-PROFILE-01', 'Profile completeness', 'Country, Course, Intake, and Qualification filled', 15, 15),
  factor('SCORE-PROFILE-02', 'Profile completeness', 'Two or three profile fields filled', 8, 15),
  factor('SCORE-ENGAGE-01', 'Engagement', 'Meeting completed', 15, 15),
  factor('SCORE-ENGAGE-02', 'Engagement', 'Call longer than 10 minutes completed', 10, 15),
  factor('SCORE-ENGAGE-03', 'Engagement', 'WhatsApp reply only', 5, 15),
  factor('SCORE-BUDGET-01', 'Budget stated', 'Budget_Range filled', 10, 10),
  factor('SCORE-PARENT-01', 'Parent involved', 'Parent_Mobile filled or parent meeting completed', 10, 10),
  factor('SCORE-URGENCY-01', 'Urgency', 'Intake within 6 months', 10, 10),
  factor('SCORE-URGENCY-02', 'Urgency', 'Intake within 6 to 12 months', 5, 10),
  factor('SCORE-DOCS-01', 'Documents started', 'At least one document Received or Verified', 10, 10),
  factor('SCORE-PENALTY-01', 'Duplicate penalty', 'Duplicate_Flag = ALERT', -5, null),
  factor('SCORE-PENALTY-02', 'Inactivity penalty', 'No activity for 7+ days in NEW or CONTACTED', -10, null, 'scheduled'),
];
