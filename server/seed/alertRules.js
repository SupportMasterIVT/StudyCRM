const alert = (alertCode, type, condition, severity, notify, autoAction, mechanism, extra = {}) => ({
  alertCode, type, condition, severity, notify, autoAction, mechanism, ...extra,
});

export const alertRules = [
  alert('ALT-01', 'Duplicate_Hard', 'Mobile or email exact on intake', 'Critical', ['Intake', 'Manager'], 'Block / merge', 'synchronous'),
  alert('ALT-02', 'Duplicate_Soft', 'Name+City or Parent_Mobile', 'High', ['Intake', 'Owners'], 'Flag ALERT', 'queue'),
  alert('ALT-03', 'SLA_First_Contact', 'NEW without contact in 1 working day', 'High', ['Owner', 'Manager'], 'Escalate', 'scheduled', {
    cadence: 'Hourly during working hours',
    decisionStatus: 'pending',
    decisionNote: 'Working-day calendar and 24-hour versus one-working-day rule require approval.',
  }),
  alert('ALT-04', 'SLA_Next_Action', 'Next_Action_Date < TODAY', 'High', ['Owner'], 'Overdue list', 'scheduled', { cadence: 'Daily' }),
  alert('ALT-05', 'Stuck_Stage', 'Days in stage > configured Max_Days', 'Medium', ['Owner', 'Manager'], 'Flag', 'scheduled', { cadence: 'Daily' }),
  alert('ALT-06', 'Missing_Docs', 'Mandatory documents pending beyond SLA', 'Medium', ['Owner'], 'Task item', 'scheduled', { cadence: 'Daily' }),
  alert('ALT-07', 'HRDA_Pending', 'HRDA required and not Complete at VISA_PREP or later', 'High', ['Owner'], 'Block advance', 'synchronous'),
  alert('ALT-08', 'Apostille_Pending', 'Apostille required and not Complete at VISA_PREP or later', 'High', ['Owner'], 'Block advance', 'synchronous'),
  alert('ALT-09', 'No_Owner', 'Owner blank for more than 4 hours', 'Critical', ['Manager'], 'Assign duty', 'scheduled', {
    cadence: 'Pending: 15 minutes or hourly',
    decisionStatus: 'pending',
    decisionNote: 'Sweep cadence and Duty Counsellor assignment require approval.',
  }),
  alert('ALT-10', 'Lost_No_Reason', 'LOST without Lost_Reason', 'Critical', ['System'], 'Block transition', 'synchronous'),
];
