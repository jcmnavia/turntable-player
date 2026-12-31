import {useId} from 'react';

export interface Choice<T> {
  value: T;
  label: string;
  /** A second line under the label. */
  blurb?: string;
  /** CSS colour of a dot before the label. */
  color?: string;
}

/** One choice out of a few, as native radios: the arrow keys move between them. */
export function Choices<T extends string | number>({
  legend,
  value,
  options,
  onChoose,
  variant = 'row',
  numeric,
  scroll,
  disabled,
  describedBy,
}: {
  legend: string;
  value: T;
  options: readonly Choice<T>[];
  onChoose: (value: T) => void;
  variant?: 'row' | 'list';
  /** The labels are numbers. */
  numeric?: boolean;
  /** One row that scrolls sideways on a small screen. */
  scroll?: boolean;
  disabled?: boolean;
  describedBy?: string;
}) {
  const name = useId();

  return (
    <fieldset
      className="tt-choices"
      data-variant={variant}
      data-numeric={numeric}
      data-scroll={scroll}
      disabled={disabled}
      aria-describedby={describedBy}
    >
      <legend className="tt-label">{legend}</legend>
      <div className="tt-options">
        {options.map((option) => (
          <label key={option.value} className="tt-option">
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChoose(option.value)}
              aria-labelledby={`${name}-${option.value}`}
              aria-describedby={option.blurb ? `${name}-${option.value}-blurb` : undefined}
            />
            {option.color && (
              <span className="tt-dot" style={{backgroundColor: option.color}} aria-hidden="true" />
            )}
            <span className="tt-option-text">
              <span id={`${name}-${option.value}`}>{option.label}</span>
              {option.blurb && (
                <span id={`${name}-${option.value}-blurb`} className="tt-soft">
                  {option.blurb}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
