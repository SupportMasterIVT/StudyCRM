// Shared between Finance.jsx (filter bar) and TransactionFormModal.jsx (type select) so
// the two can't drift on labels for Transaction.txnType (Chunk 23, 6-value enum).
export const TransactionTypeLabels = {
  Advisory_Fee: 'Advisory Fee',
  Service_Fee: 'Service Fee',
  Expected_Commission: 'Expected Commission',
  Commission_Received: 'Commission Received',
  Refund: 'Refund',
  Other: 'Other',
  Agent_Commission_Payable: 'Agent Commission Payable',
  Partner_Commission_Payable: 'Partner Commission Payable',
  Counsellor_Incentive_Payable: 'Counsellor Incentive Payable',
};

export const PayoutTransactionTypes = [
  'Agent_Commission_Payable',
  'Partner_Commission_Payable',
  'Counsellor_Incentive_Payable',
];
