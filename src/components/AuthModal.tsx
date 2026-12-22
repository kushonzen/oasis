import React, { useEffect, useState } from 'react';
import { X, LogIn, UserPlus } from 'lucide-react';
import { authLogin, authRegister, type AuthResponse } from '../utils/api.ts';
import type { AppLocale } from '../utils/i18n.ts';

interface Props {
  initialMode?: 'login' | 'register';
  locale: AppLocale;
  onSuccess: (auth: AuthResponse) => void;
  onClose: () => void;
}

const ERROR_MESSAGES: Record<AppLocale, Record<string, string>> = {
  uk: {
    INVALID_EMAIL: 'Введи коректну email-адресу.',
    WEAK_PASSWORD: 'Пароль має містити щонайменше 8 символів.',
    EMAIL_ALREADY_EXISTS: 'Цей email уже зареєстрований.',
    INVALID_CREDENTIALS: 'Невірний email або пароль.',
    REGISTER_FAILED: 'Не вдалося створити акаунт. Перевір підключення до сервера.',
    LOGIN_FAILED: 'Не вдалося увійти. Перевір підключення до сервера.',
  },
  en: {
    INVALID_EMAIL: 'Please enter a valid email address.',
    WEAK_PASSWORD: 'Password must be at least 8 characters long.',
    EMAIL_ALREADY_EXISTS: 'This email is already registered.',
    INVALID_CREDENTIALS: 'Invalid email or password.',
    REGISTER_FAILED: 'Could not create account. Check server connection.',
    LOGIN_FAILED: 'Could not sign in. Check server connection.',
  },
};

export const AuthModal: React.FC<Props> = ({ initialMode = 'register', locale, onSuccess, onClose }) => {
  const isEn = locale === 'en';
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(ERROR_MESSAGES[locale].INVALID_EMAIL);
      return;
    }
    if (password.length < 8) {
      setError(ERROR_MESSAGES[locale].WEAK_PASSWORD);
      return;
    }

    setSubmitting(true);
    try {
      const result =
        mode === 'register'
          ? await authRegister({ email: email.trim(), password, displayName: displayName.trim() || undefined })
          : await authLogin({ email: email.trim(), password });
      onSuccess(result);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setError(
        ERROR_MESSAGES[locale][code] ??
          (mode === 'register' ? ERROR_MESSAGES[locale].REGISTER_FAILED : ERROR_MESSAGES[locale].LOGIN_FAILED)
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1120,
        background: 'rgba(2, 6, 23, 0.84)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel" style={{ width: '100%', maxWidth: '420px', position: 'relative' }}>
        <button
          type="button"
          className="icon-badge-btn"
          onClick={onClose}
          aria-label={isEn ? 'Close' : 'Закрити'}
          style={{ position: 'absolute', top: '14px', right: '14px' }}
        >
          <X size={18} />
        </button>

        <h2 className="text-amber" style={{ margin: '0 0 6px', fontSize: '1.25rem' }}>
          {mode === 'register'
            ? isEn ? 'Create account' : 'Створити акаунт'
            : isEn ? 'Sign in' : 'Вхід'}
        </h2>
        <p className="text-muted" style={{ fontSize: '0.82rem', margin: '0 0 18px', lineHeight: 1.45 }}>
          {mode === 'register'
            ? isEn
              ? 'All your saved genres, favorites, and feedback will transfer automatically.'
              : 'Усі збережені жанри, обране та оцінки перенесуться автоматично.'
            : isEn
            ? 'Access your saved profile from any device.'
            : 'Отримай доступ до свого профілю з будь-якого пристрою.'}
        </p>

        <div className="switch-wrapper" style={{ marginBottom: '18px', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
          <button
            type="button"
            className={`switch-option ${mode === 'register' ? 'selected' : ''}`}
            style={{ background: 'transparent', border: 'none', padding: '7px' }}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            {isEn ? 'Register' : 'Реєстрація'}
          </button>
          <button
            type="button"
            className={`switch-option ${mode === 'login' ? 'selected' : ''}`}
            style={{ background: 'transparent', border: 'none', padding: '7px' }}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            {isEn ? 'Sign in' : 'Вхід'}
          </button>
          <div className="switch-marker" style={{ width: 'calc(50% - 4px)', left: mode === 'register' ? '4px' : '50%' }} />
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {mode === 'register' && (
            <input
              className="glass-input"
              type="text"
              placeholder={isEn ? 'Name (optional)' : 'Ім’я (необов’язково)'}
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              maxLength={60}
            />
          )}

          <input
            className="glass-input"
            type="email"
            placeholder="Email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            autoComplete="email"
          />

          <input
            className="glass-input"
            type="password"
            placeholder={isEn ? 'Password (min 8 characters)' : 'Пароль (від 8 символів)'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            minLength={8}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          />

          {error && (
            <div style={{ fontSize: '0.82rem', color: '#fca5a5', padding: '8px 10px', borderRadius: '4px', background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.35)' }}>
              {error}
            </div>
          )}

          <button type="submit" className="glass-button active" disabled={submitting} style={{ width: '100%', padding: '11px', marginTop: '4px' }}>
            {mode === 'register' ? <UserPlus size={15} /> : <LogIn size={15} />}
            {submitting
              ? isEn ? 'Please wait...' : 'Зачекай...'
              : mode === 'register'
              ? isEn ? 'Create & transfer data' : 'Створити і перенести дані'
              : isEn ? 'Sign in' : 'Увійти'}
          </button>
        </form>
      </div>
    </div>
  );
};
