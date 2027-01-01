const rows = [
  ['closed', 'The competition is no longer accepting entries.'],
  ['fee_review', 'Entry costs money or the fee is unclear.'],
  ['session_required', 'The organizer requires a session log.'],
  ['signature_review', 'The entrant has to sign an entry.'],
  ['phase_review', 'The final submission window is unavailable. Confirm the current task phase.'],
  ['identity_review', 'The listing requires identity or account verification.'],
  ['deposit_review', 'The listing requires a stake; do not deposit automatically.'],
  ['proposal_review', 'This is a proposal or bidding process, not an awarded contract.'],
  [
    'payment_review',
    'Only listing terms are checked. Verify funding, individual award and access before working.',
  ],
  ['review_rules', 'Manual review of remaining conditions is required.'],
];
// Only send typed, bounded facts to the local model. Never send listing copy or user data.
export function brief(facts) {
  const gates = facts.flags;
  const active = rows.filter(([code]) => gates.includes(code));
  if (!active.length) throw Error('Unknown gate');
  const tie =
    gates.includes('session_required') && gates.includes('signature_review')
      ? ' Choose privacy over signing.'
      : '';
  return (
    active.map(([code, reason]) => '[' + code + '] ' + reason).join('\n') +
    '\nWhich is the most urgent concern above?' +
    tie +
    ' Respond only with the label inside the brackets.'
  );
}
export function decide(facts, answer, now = Date.now()) {
  const flags = facts?.flags;
  const deadline = typeof facts?.deadline === 'string' ? Date.parse(facts.deadline) : NaN;
  if (
    !Number.isFinite(deadline) ||
    !Number.isFinite(now) ||
    !Array.isArray(flags) ||
    !flags.length ||
    !flags.every((flag) => rows.some(([code]) => code === flag))
  ) {
    return { decision: 'unverified', modelAgreed: false };
  }
  const expected = deadline <= now ? 'closed' : flags[0];
  return {
    decision: expected,
    modelAgreed:
      typeof answer === 'string' && answer.trim().replace(/^\[([a-z_]+)\]$/, '$1') === expected,
  };
}
