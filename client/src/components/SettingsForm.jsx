export function SettingsForm({ value, onChange, disabled }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  const num = (k) => ({
    type: 'number',
    value: value[k],
    disabled,
    onChange: (e) => set(k, e.target.value === '' ? '' : Number(e.target.value)),
  });
  return (
    <div className="settings-form">
      <label>Starting chips<input {...num('startingStack')} min={20} /></label>
      <label>Small blind<input {...num('smallBlind')} min={1} /></label>
      <label>Big blind<input {...num('bigBlind')} min={1} /></label>
      <label>Turn timer (s)<input {...num('turnTime')} min={10} max={120} /></label>
      <label className="toggle">
        <input type="checkbox" checked={value.sniping} disabled={disabled} onChange={(e) => set('sniping', e.target.checked)} />
        <span className="switch" />
        Sniping at showdown
      </label>
      <label className="toggle">
        <input type="checkbox" checked={value.allowRebuy} disabled={disabled} onChange={(e) => set('allowRebuy', e.target.checked)} />
        <span className="switch" />
        Allow rebuys
      </label>
    </div>
  );
}
