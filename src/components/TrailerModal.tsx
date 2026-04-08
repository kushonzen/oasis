import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface Props {
  clipUrl: string | null;
  onClose: () => void;
}

export const TrailerModal: React.FC<Props> = ({ clipUrl, onClose }) => {
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  if (!clipUrl) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.8)',
      backdropFilter: 'blur(10px)',
      zIndex: 1000,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }}>
      <div className="glass-panel" ref={modalRef} style={{ width: '90%', maxWidth: '800px', position: 'relative', padding: '24px' }}>
        <button onClick={onClose} style={{
           position: 'absolute', top: '16px', right: '16px', 
           background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', cursor: 'pointer',
           borderRadius: '50%', padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <X size={24} />
        </button>
        <video 
           src={clipUrl} 
           autoPlay controls 
           style={{ width: '100%', borderRadius: '8px', outline: 'none', backgroundColor: '#000', marginTop: '24px' }}
        />
      </div>
    </div>
  );
};
