import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

interface SingleProps {
  multiple?: false;
  value: string;
  options: SelectOption[];
  placeholder?: string;
  label?: string;
  onChange: (value: string) => void;
  style?: React.CSSProperties;
}

interface MultiProps {
  multiple: true;
  values: string[];
  options: SelectOption[];
  placeholder?: string;
  label?: string;
  accent?: 'amber' | 'sky' | 'danger';
  onChange: (values: string[]) => void;
  style?: React.CSSProperties;
}

export const GlassSelect: React.FC<SingleProps | MultiProps> = props => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const displayLabel = props.multiple
    ? props.values.length === 0
      ? props.placeholder ?? 'Выбрать...'
      : props.values.length <= 2
      ? props.values
          .map(v => props.options.find(o => o.value === v)?.label ?? v)
          .join(', ')
      : `Обрано: ${props.values.length}`
    : props.options.find(o => o.value === props.value)?.label ?? props.placeholder ?? 'Выбрать...';

  const hasSelection = props.multiple ? props.values.length > 0 : Boolean(props.value);

  return (
    <div ref={rootRef} className="glass-select" style={props.style}>
      {props.label && <div className="glass-select-label">{props.label}</div>}
      <button
        type="button"
        className={`glass-select-trigger ${open ? 'open' : ''} ${hasSelection ? 'has-value' : ''}`}
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {displayLabel}
        </span>
        <ChevronDown
          size={16}
          style={{
            flexShrink: 0,
            color: '#94a3b8',
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      </button>

      {open && (
        <div className="glass-select-menu" role="listbox">
          {props.options.map(opt => {
            const selected = props.multiple
              ? props.values.includes(opt.value)
              : props.value === opt.value;

            const handlePick = () => {
              if (props.multiple) {
                const next = selected
                  ? props.values.filter(v => v !== opt.value)
                  : [...props.values, opt.value];
                props.onChange(next);
              } else {
                props.onChange(opt.value);
                setOpen(false);
              }
            };

            const accentClass = props.multiple && props.accent ? `accent-${props.accent}` : '';

            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                className={`glass-select-option ${selected ? `selected ${accentClass}` : ''}`}
                onClick={handlePick}
              >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {opt.label}
                </span>
                {selected && <Check size={14} style={{ flexShrink: 0 }} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
