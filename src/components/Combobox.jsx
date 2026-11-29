import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';

const SHOWN = 100;    // options rendered at once; typing narrows the list

/**
 * A select you can type into. `options` are { value, label, hint }; `value` is
 * the chosen option's value or null. `icon` puts an icon at the start of the
 * field; `hideLabel` keeps the label for screen readers only.
 */
export default function Combobox({
  label, placeholder, options, value, onChange, disabled = false, emptyText = 'No match',
  hideLabel = false, icon: Icon = null, step = null,
}) {
  const id = useId();
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(null);    // null while the field shows the chosen value
  const [active, setActive] = useState(0);

  const chosen = useMemo(() => options.find((option) => option.value === value) ?? null, [options, value]);

  const matches = useMemo(() => {
    const text = (query ?? '').trim().toLowerCase();
    if (!text) return options;
    const starts = [];
    const contains = [];
    for (const option of options) {
      const at = option.label.toLowerCase().indexOf(text);
      if (at === 0) starts.push(option);
      else if (at > 0) contains.push(option);
    }
    return starts.concat(contains);
  }, [options, query]);
  const shown = matches.slice(0, SHOWN);

  useEffect(() => {
    if (open) listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function close() {
    setOpen(false);
    setQuery(null);
  }

  function choose(option) {
    onChange(option.value);
    close();
  }

  function show() {
    if (disabled) return;
    setActive(Math.max(0, shown.findIndex((option) => option.value === value)));
    setOpen(true);
  }

  function onKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) { show(); return; }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => Math.min(shown.length - 1, Math.max(0, current + step)));
    } else if (event.key === 'Enter') {
      if (open && shown[active]) { event.preventDefault(); choose(shown[active]); }
    } else if (event.key === 'Escape') {
      if (open) { event.preventDefault(); close(); }
    }
  }

  return (
    <div className="field" data-disabled={disabled || undefined} data-filled={chosen ? true : undefined}>
      <label htmlFor={`${id}-input`} className={hideLabel ? 'visually-hidden' : undefined}>
        {step !== null && <span className="step" data-done={chosen ? true : undefined} aria-hidden="true">{step}</span>}
        {label}
      </label>
      <div className="field-control" data-lead={Icon ? true : undefined}>
        {Icon && <Icon className="field-lead" size={16} strokeWidth={2} aria-hidden="true" />}
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && shown[active] ? `${id}-option-${active}` : undefined}
          autoComplete="off"
          spellCheck="false"
          disabled={disabled}
          placeholder={placeholder}
          value={query ?? chosen?.label ?? ''}
          onChange={(event) => { setQuery(event.target.value); setActive(0); setOpen(true); }}
          onMouseDown={() => { if (!open) show(); }}
          onFocus={(event) => event.target.select()}
          onBlur={close}
          onKeyDown={onKeyDown}
        />
        {chosen && !disabled ? (
          <button
            type="button"
            className="field-icon"
            aria-label={`Clear ${label.toLowerCase()}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => { onChange(null); close(); inputRef.current?.focus(); }}
          >
            <X size={15} strokeWidth={2} aria-hidden="true" />
          </button>
        ) : (
          <span className="field-icon" aria-hidden="true"><ChevronDown size={15} strokeWidth={2} /></span>
        )}
      </div>

      {open && (
        <ul ref={listRef} id={`${id}-list`} role="listbox" aria-label={label} className="options">
          {shown.map((option, position) => (
            <li
              key={option.value}
              id={`${id}-option-${position}`}
              role="option"
              aria-selected={option.value === value}
              data-active={position === active}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(position)}
              onClick={() => choose(option)}
            >
              <span>{option.label}</span>
              {option.hint && <span className="option-hint">{option.hint}</span>}
            </li>
          ))}
          {shown.length === 0 && <li className="options-note" role="presentation">{emptyText}</li>}
          {matches.length > SHOWN && (
            <li className="options-note" role="presentation">
              Showing {SHOWN} of {matches.length.toLocaleString('en-IN')}. Type to narrow the list.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
