import { decide } from './reviewer.mjs';
const get = (id) => document.getElementById(id);
const deadline = '2027-01-01T00:00:00Z';
function update() {
  const log = get('log').checked,
    closed = get('closed').checked;
  const facts = {
    deadline,
    flags: log ? ['session_required', 'signature_review'] : ['signature_review'],
  };
  const result = decide(facts, get('pick').value, Date.parse(deadline) - (closed ? 0 : 60000));
  get('outcome').textContent =
    (result.modelAgreed ? 'Confirmed · ' : 'Corrected · ') +
    {
      closed: 'Entry closed',
      session_required: 'Review session privacy first',
      signature_review: 'Review the signature request',
    }[result.decision];
  get('why').textContent = closed
    ? 'The deadline passed during the interruption. A prior answer cannot reopen the contest.'
    : log
      ? 'A session log can disclose private work. Check what would be shared before signing.'
      : 'Only the signature condition remains. Review the terms before you sign.';
}
get('trial').addEventListener('change', update);
update();
