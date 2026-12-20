import React from 'react';
import type { Atmosphere } from '../core/types.ts';
import type { AppLocale } from '../utils/i18n.ts';
import { getTranslations } from '../utils/i18n.ts';
import { Sun, CloudRain, Moon } from 'lucide-react';

interface Props {
  current: Atmosphere;
  locale: AppLocale;
  onChange: (a: Atmosphere) => void;
}

export const AtmosphereSelector: React.FC<Props> = ({ current, locale, onChange }) => {
  const t = getTranslations(locale);
  return (
    <div style={{ display: 'inline-flex', gap: '4px', padding: '4px', borderRadius: '999px', background: 'rgba(15,23,42,0.55)', border: '1px solid rgba(255,255,255,0.1)' }}>
      <button
        type="button"
        className={`atm-icon-btn ${current === 'morning' ? 'active' : ''}`}
        onClick={() => onChange('morning')}
        title={t.morning}
        aria-label={t.morning}
      >
        <Sun size={16} />
      </button>
      <button
        type="button"
        className={`atm-icon-btn ${current === 'day' ? 'active' : ''}`}
        onClick={() => onChange('day')}
        title={t.day}
        aria-label={t.day}
      >
        <CloudRain size={16} />
      </button>
      <button
        type="button"
        className={`atm-icon-btn ${current === 'night' ? 'active' : ''}`}
        onClick={() => onChange('night')}
        title={t.night}
        aria-label={t.night}
      >
        <Moon size={16} />
      </button>
    </div>
  );
};
