import { hash, read } from './facts.mjs';
export function taskURL(id) {
  if (!/^0x[a-f0-9]{64}$/.test(id)) throw Error('Invalid task identifier');
  return 'https://api.taskmarket.dev/api/tasks/' + id;
}
export function inspectTask(id, data, now = Date.now()) {
  const source = taskURL(id),
    d = data.task ?? data;
  if (
    d.id !== id ||
    !['bounty', 'pitch', 'bid', 'auction'].includes(d.mode) ||
    ![8453, 4217].includes(d.chainId) ||
    !['open', 'completed', 'cancelled', 'claimed', 'in_progress', 'expired'].includes(d.status) ||
    !Number.isFinite(Date.parse(d.expiryTime)) ||
    !Number.isFinite(now)
  )
    throw Error('Unexpected task');
  if (d.taskVisibility !== 'public' || d.hasAccessPassword !== false) throw Error('Private task');
  if (
    !Array.isArray(d.verifiedBy) ||
    d.verifiedBy.some((x) => typeof x !== 'string') ||
    !Array.isArray(d.identity) ||
    d.identity.some((x) => typeof x !== 'string') ||
    typeof d.stakeRequired !== 'boolean' ||
    typeof d.submissionWindowOpen !== 'boolean' ||
    !/^\d+$/.test(d.netReward) ||
    typeof d.netReward !== 'string'
  )
    throw Error('Ambiguous terms');
  let deadline = d.expiryTime;
  if (['pitch', 'bid', 'auction'].includes(d.mode)) {
    const phaseEnd = d.mode === 'pitch' ? d.pitchDeadline : d.bidDeadline;
    if (typeof phaseEnd !== 'string' || !Number.isFinite(Date.parse(phaseEnd)))
      throw Error('Unknown phase deadline');
    if (Date.parse(phaseEnd) < Date.parse(deadline)) deadline = phaseEnd;
  }
  const flags = [];
  if (d.status !== 'open' || Date.parse(deadline) <= now || d.claimedBy) flags.push('closed');
  if (d.mode === 'bounty' && d.submissionWindowOpen !== true) flags.push('phase_review');
  if (d.verifiedBy.length || d.identity.length) flags.push('identity_review');
  if (d.stakeRequired) flags.push('deposit_review');
  if (['pitch', 'bid', 'auction'].includes(d.mode)) flags.push('proposal_review');
  flags.push('payment_review');
  return {
    slug: 'taskmarket-' + id,
    sources: [source],
    deadline,
    chainId: d.chainId,
    declaredAsset: d.chainId === 8453 ? 'USDC' : 'OUSD',
    declaredNetAtomic: d.netReward,
    mode: d.mode,
    flags,
    evidenceHash: hash(d),
    note: 'Listing terms only. Recipient eligibility, individual prize share and on-chain funding are not verified.',
  };
}
if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  try {
    const id = process.argv[2],
      url = taskURL(id),
      data = await read(url);
    console.log(JSON.stringify(inspectTask(id, data), null, 2));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
