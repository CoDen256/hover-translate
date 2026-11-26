import { FC, useCallback } from "react";

interface SizeSliderProps {
  id: string;
  label: string;
  ariaLabel: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  step: number;
  isDefault: boolean;
  onChange: (value: number) => void;
}

// One labelled slider with its current value printed beside it in a mono,
// tabular readout — greyed while the value is still the default, so
// "untouched" is visible without reading the number (mockup, D1).
export const SizeSlider: FC<SizeSliderProps> = ({
  id,
  label,
  ariaLabel,
  unit,
  value,
  min,
  max,
  step,
  isDefault,
  onChange,
}) => {
  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => onChange(Number(event.target.value)),
    [onChange],
  );

  const fill = `${(((value - min) / (max - min)) * 100).toFixed(2)}%`;

  return (
    <div className="cz-ctl">
      <label className="cz-ctl__label" htmlFor={id}>{label}</label>
      <output className={`cz-ctl__val${isDefault ? " is-default" : ""}`} htmlFor={id}>
        {value}<u>{unit}</u>
      </output>
      <input
        className="cz-range"
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={ariaLabel}
        style={{ "--cz-fill": fill } as React.CSSProperties}
        onChange={handleChange}
      />
      <div className="cz-ticks"><span>{min}</span><span>{max}</span></div>
    </div>
  );
};
