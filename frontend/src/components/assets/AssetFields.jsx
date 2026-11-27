import FormField from '../common/FormField.jsx';

const statuses = ['Available', 'In use', 'Under repair', 'Missing', 'Retired'];

export default function AssetFields({
  values,
  onChange,
  onBlur,
  touched,
  submitted,
  disabled = false,
}) {
  const assetIdError = (submitted || touched.assetId) && !values.assetId.trim()
    ? 'Asset ID is required.'
    : '';
  const categoryError = (submitted || touched.category) && !values.category.trim()
    ? 'Category is required.'
    : '';

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <FormField
        disabled={disabled}
        error={assetIdError}
        label="Asset ID / Identification Number"
        name="assetId"
        onBlur={() => onBlur('assetId')}
        onChange={(event) => onChange('assetId', event.target.value)}
        placeholder="Enter the asset identification number"
        required
        value={values.assetId}
      />
      <FormField
        disabled={disabled}
        error={categoryError}
        label="Asset Category"
        name="category"
        onBlur={() => onBlur('category')}
        onChange={(event) => onChange('category', event.target.value)}
        placeholder="Enter an asset category"
        required
        value={values.category}
      />
      {[
        ['zone', 'Zone', 'e.g. North'],
        ['aisle', 'Aisle', 'e.g. A-03'],
        ['rack', 'Rack', 'e.g. R-12'],
        ['shelfBin', 'Shelf / Bin', 'e.g. B-04'],
      ].map(([name, label, placeholder]) => (
        <FormField
          disabled={disabled}
          key={name}
          label={label}
          name={name}
          onChange={(event) => onChange(name, event.target.value)}
          placeholder={placeholder}
          value={values[name]}
        />
      ))}
      <div>
        <label className="mb-2 block text-sm font-medium text-slate-800" htmlFor="asset-status">
          Status
        </label>
        <select
          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={disabled}
          id="asset-status"
          onChange={(event) => onChange('status', event.target.value)}
          value={values.status}
        >
          {statuses.map((status) => (
            <option key={status} value={status}>{status}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
