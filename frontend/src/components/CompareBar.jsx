import { FiColumns, FiRepeat, FiX } from 'react-icons/fi';

export default function CompareBar({
  models = [],
  selectedModels,
  onChangeModels,
  compareTemps,
  onChangeTemps,
  disabled,
  onClose,
}) {
  const [modelA, modelB] = selectedModels;
  const sameModel = modelA && modelA === modelB;

  return (
    <div className="compare-bar" role="region" aria-label="Model comparison settings">
      <div className="compare-bar-title">
        <FiColumns aria-hidden="true" />
        <span>Compare side by side</span>
      </div>

      <div className="compare-selectors">
        <label className="compare-select-wrap">
          <span className="compare-tag tag-a">A</span>
          <select
            aria-label="Model A"
            disabled={disabled || !models.length}
            value={modelA}
            onChange={(event) => onChangeModels([event.target.value, modelB])}
          >
            {models.length ? models.map((model) => (
              <option key={model} value={model}>{model}</option>
            )) : <option value="">Loading models…</option>}
          </select>
        </label>

        <button
          type="button"
          className="icon-btn compare-swap"
          disabled={disabled || models.length < 2}
          onClick={() => {
            onChangeModels([modelB, modelA]);
            onChangeTemps?.([compareTemps[1], compareTemps[0]]);
          }}
          aria-label="Swap Model A and Model B"
          title="Swap Model A and Model B"
        >
          <FiRepeat />
        </button>

        <label className="compare-select-wrap">
          <span className="compare-tag tag-b">B</span>
          <select
            aria-label="Model B"
            disabled={disabled || !models.length}
            value={modelB}
            onChange={(event) => onChangeModels([modelA, event.target.value])}
          >
            {models.length ? models.map((model) => (
              <option key={model} value={model}>{model}</option>
            )) : <option value="">Loading models…</option>}
          </select>
        </label>

        {sameModel && (
          <span className="compare-same-note">
            Same model — comparing temp {compareTemps[0]} vs {compareTemps[1]}
          </span>
        )}
      </div>

      <button
        type="button"
        className="icon-btn compare-close"
        disabled={disabled}
        onClick={onClose}
        aria-label="Exit compare mode"
        title="Exit compare mode"
      >
        <FiX />
      </button>
    </div>
  );
}
