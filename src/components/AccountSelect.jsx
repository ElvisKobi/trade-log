// The account picker used on Log Entry, Today, History and Summary.
// value = an account id, or 'all' when withAll is on.
import { openAccounts, TYPE_LABEL } from '../lib/accounts.js';

export default function AccountSelect({ settings, value, onChange, withAll = false, label = 'Account' }) {
  const list = openAccounts(settings);
  const shown = list.some(a => a.id === value) || value === 'all' ? list : [...list, ...(settings.accounts || []).filter(a => a.id === value)];
  return (
    <select className="input" aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
      {withAll && <option value="all">All accounts</option>}
      {shown.map(a => (
        <option key={a.id} value={a.id}>
          {a.name}{a.type !== 'real' ? ` (${TYPE_LABEL[a.type]})` : ''}{a.archived ? ' · archived' : ''}
        </option>
      ))}
    </select>
  );
}
