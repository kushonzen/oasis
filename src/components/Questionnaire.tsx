import React, { useState } from 'react';
import type { UserMetrics } from '../types';

interface Props {
  onSubmit: (metrics: UserMetrics) => void;
}

export const Questionnaire: React.FC<Props> = ({ onSubmit }) => {
  const [metrics, setMetrics] = useState<UserMetrics>({
    energyLevel: 3,
    narrativeFocus: 'gameplay',
    sessionDuration: 3,
    pausabilityRequired: false,
    socialInteraction: 1,
    physicalControl: 3
  });

  const handleChange = (opts: Partial<UserMetrics>) => {
    setMetrics(prev => ({ ...prev, ...opts }));
  };

  return (
    <div className="glass-panel animate-fade-in delay-300" style={{ maxWidth: '600px', margin: '0 auto', width: '100%' }}>
      <h2 className="text-xl font-semibold mb-6 text-amber text-center">Your Journey Awaits</h2>
      
      {/* Energy Level */}
      <div className="mb-6">
        <label className="text-muted mb-4 block">Energy Level: {metrics.energyLevel}</label>
        <input 
          type="range" 
          min="1" max="5" 
          value={metrics.energyLevel}
          onChange={e => handleChange({ energyLevel: parseInt(e.target.value) })}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginTop: '8px', color: '#94a3b8' }}>
          <span>Exhausted</span>
          <span>Ready for action</span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
        {/* Narrative Focus */}
        <div>
          <label className="text-muted block" style={{ marginBottom: '12px' }}>Focus</label>
          <div className="switch-wrapper">
             <div className={`switch-option ${metrics.narrativeFocus === 'gameplay' ? 'selected' : ''}`} onClick={() => handleChange({ narrativeFocus: 'gameplay' })}>Game</div>
             <div className={`switch-option ${metrics.narrativeFocus === 'narrative' ? 'selected' : ''}`} onClick={() => handleChange({ narrativeFocus: 'narrative' })}>Story</div>
             <div className="switch-marker" style={{ width: '50%', left: metrics.narrativeFocus === 'gameplay' ? '0' : '50%' }}></div>
          </div>
        </div>

        {/* Pausability */}
        <div>
          <label className="text-muted block" style={{ marginBottom: '12px' }}>Pausable?</label>
          <div className="switch-wrapper">
             <div className={`switch-option ${!metrics.pausabilityRequired ? 'selected' : ''}`} onClick={() => handleChange({ pausabilityRequired: false })}>No</div>
             <div className={`switch-option ${metrics.pausabilityRequired ? 'selected' : ''}`} onClick={() => handleChange({ pausabilityRequired: true })}>Yes</div>
             <div className="switch-marker" style={{ width: '50%', left: !metrics.pausabilityRequired ? '0' : '50%' }}></div>
          </div>
        </div>
      </div>

      {/* Session Duration */}
      <div className="mb-6">
        <label className="text-muted mb-4 block">Session Duration</label>
        <input 
          type="range" 
          min="1" max="5" 
          value={metrics.sessionDuration}
          onChange={e => handleChange({ sessionDuration: parseInt(e.target.value) })}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginTop: '8px', color: '#94a3b8' }}>
          <span>Short Burst</span>
          <span>All Night</span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '32px' }}>
        {/* Social - Stacked */}
        <div>
          <label className="text-muted block" style={{ marginBottom: '12px' }}>Social</label>
          <div className="switch-wrapper" style={{ flexDirection: 'column' }}>
            <div className={`switch-option ${metrics.socialInteraction === 1 ? 'selected text-amber' : ''}`} onClick={() => handleChange({ socialInteraction: 1 })}>True Solo</div>
            <div className={`switch-option ${metrics.socialInteraction === 2 ? 'selected text-amber' : ''}`} onClick={() => handleChange({ socialInteraction: 2 })}>Co-op</div>
            <div className={`switch-option ${metrics.socialInteraction === 3 ? 'selected text-amber' : ''}`} onClick={() => handleChange({ socialInteraction: 3 })}>Multiplayer</div>
          </div>
        </div>

        {/* Control - Stacked */}
        <div>
          <label className="text-muted block" style={{ marginBottom: '12px' }}>Input</label>
          <div className="switch-wrapper" style={{ flexDirection: 'column' }}>
            <div className={`switch-option ${metrics.physicalControl === 1 ? 'selected text-amber' : ''}`} onClick={() => handleChange({ physicalControl: 1 })}>Mouse Only</div>
            <div className={`switch-option ${metrics.physicalControl === 2 ? 'selected text-amber' : ''}`} onClick={() => handleChange({ physicalControl: 2 })}>Gamepad</div>
            <div className={`switch-option ${metrics.physicalControl === 3 ? 'selected text-amber' : ''}`} onClick={() => handleChange({ physicalControl: 3 })}>Full KBM</div>
          </div>
        </div>
      </div>

      <div style={{ textAlign: 'center' }}>
        <button className="glass-button" style={{ width: '100%', padding: '16px', fontSize: '1.2rem', justifyContent: 'center'}} onClick={() => onSubmit(metrics)}>
          Reveal Destinations
        </button>
      </div>

    </div>
  );
};
