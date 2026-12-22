// The account picker used on Log Entry, Today, History and Summary.
// value = an account id, or 'all' when withAll is on.
import { openAccounts, TYPE_LABEL } from '../lib/accounts.js';

// onManage: the last option, "Manage accounts…", opens Settings (Accounts is at the top).
export default function AccountSelect({ settings, value, onChange, withAll = false, label = 'Account', onManage }) {
  const list = openAccounts(settings);
  const shown = list.some(a => a.id === value) || value === 'all' ? list : [...list, ...(settings.accounts || []).filter(a => a.id === value)];
  return (
    <select className="input" aria-label={label} value={value}
      onChange={e => (e.target.value === '__manage' ? onManage?.() : onChange(e.target.value))}>
      {withAll && <option value="all">All accounts</option>}
      {shown.map(a => (
        <option key={a.id} value={a.id}>
          {a.name}{a.type !== 'real' ? ` (${TYPE_LABEL[a.type]})` : ''}{a.archived ? ' · archived' : ''}
        </option>
      ))}
      {onManage && <option value="__manage">Manage accounts…</option>}
    </select>
  );
}
