import React, { useEffect, useRef } from 'react';
import { X, ExternalLink } from 'lucide-react';
import { isSafeHttpUrl } from '../core/mediaManager.ts';

interface Props {
  clipUrl: string | null;
  fallbackSearchUrl?: string | null;
  title?: string;
  onClose: () => void;
}

export const TrailerModal: React.FC<Props> = ({ clipUrl, fallbackSearchUrl, title, onClose }) => {
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [onClose]);

  const safeClip = isSafeHttpUrl(clipUrl) ? clipUrl : null;
  const safeFallback = isSafeHttpUrl(fallbackSearchUrl) ? fallbackSearchUrl : null;

  if (!safeClip && !safeFallback) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0,0,0,0.82)',
        backdropFilter: 'blur(10px)',
        zIndex: 1100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div className="glass-panel" ref={modalRef} style={{ width: '100%', maxWidth: '820px', position: 'relative', padding: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#f8fafc' }}>{title ?? 'Трейлер'}</h3>
          <button
            onClick={onClose}
            aria-label="Закрыть окно трейлера"
            style={{
              background: 'rgba(0,0,0,0.5)',
              border: '1px solid rgba(255,255,255,0.2)',
              color: '#fff',
              cursor: 'pointer',
              borderRadius: '50%',
              padding: '8px',
              display: 'flex',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {safeClip ? (
          <video
            src={safeClip}
            controls
            preload="metadata"
            style={{ width: '100%', borderRadius: '8px', outline: 'none', backgroundColor: '#000' }}
          />
        ) : (
          <div style={{ padding: '32px', textAlign: 'center', color: '#cbd5e1' }}>
            <p style={{ marginBottom: '16px' }}>
              Прямой видеофайл трейлера отсутствует в текущем кэше. Вы можете открыть поиск официального трейлера на YouTube:
            </p>
            {safeFallback && (
              <a
                href={safeFallback}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-button active"
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={16} /> Найти официальный трейлер
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
