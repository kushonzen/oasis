import React from 'react';
import type { Atmosphere } from '../types';
import { Sun, CloudRain, Moon } from 'lucide-react';

interface Props {
  current: Atmosphere;
  onChange: (a: Atmosphere) => void;
}

export const AtmosphereSelector: React.FC<Props> = ({ current, onChange }) => {
  return (
    <div className="glass-panel animate-fade-in delay-200" style={{ display: 'flex', gap: '16px', justifyContent: 'center', marginBottom: '32px' }}>
      <button 
        className={`glass-button ${current === 'morning' ? 'active' : ''}`}
        onClick={() => onChange('morning')}
      >
        <Sun size={20} /> Morning
      </button>
      <button 
        className={`glass-button ${current === 'day' ? 'active' : ''}`}
        onClick={() => onChange('day')}
      >
        <CloudRain size={20} /> Day
      </button>
      <button 
        className={`glass-button ${current === 'night' ? 'active' : ''}`}
        onClick={() => onChange('night')}
      >
        <Moon size={20} /> Night
      </button>
    </div>
  );
};
