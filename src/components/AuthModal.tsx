import { useState, type FormEvent } from 'react'
import { Cloud, LogIn, LogOut, ShieldAlert, UserPlus, X } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import type { GameState } from '../game/data'

export type MigrationConflict = {
  userId: string
  email: string
  localState: GameState
  remoteState: GameState
}

type Props = {
  open: boolean
  configured: boolean
  user: User | null
  conflict: MigrationConflict | null
  busy: boolean
  message: string
  onClose: () => void
  onSignIn: (email: string, password: string) => Promise<void>
  onSignUp: (email: string, password: string) => Promise<void>
  onSignOut: () => Promise<void>
  onResolveConflict: (choice: 'keep_account' | 'migrate_guest' | 'stay_guest') => Promise<void>
}

export function AuthModal({
  open,
  configured,
  user,
  conflict,
  busy,
  message,
  onClose,
  onSignIn,
  onSignUp,
  onSignOut,
  onResolveConflict,
}: Props) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  if (!open && !conflict) return null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!email.trim() || password.length < 6 || busy) return
    if (mode === 'login') await onSignIn(email.trim(), password)
    else await onSignUp(email.trim(), password)
  }

  return (
    <div
      className="auth-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="panel auth-modal">
        <div className="auth-modal-header">
          <div className="panel-title">
            <span className="panel-icon">
              {conflict ? <ShieldAlert size={20} /> : <Cloud size={20} />}
            </span>
            <div>
              <h2 id="auth-modal-title">
                {conflict
                  ? 'Save data conflict'
                  : user
                    ? 'Adventure account'
                    : mode === 'login'
                      ? 'Sign in'
                      : 'Create account'}
              </h2>
              <p>
                {conflict
                  ? 'Choose which save to keep for this account.'
                  : user
                    ? 'Cloud progress syncs with your local device backup.'
                    : 'Play as a guest anytime, or sign in to sync across devices.'}
              </p>
            </div>
          </div>
          {!conflict && (
            <button
              type="button"
              className="icon-button"
              onClick={onClose}
              aria-label="Close account dialog"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <div className="form-divider" />

        {conflict ? (
          <div className="auth-conflict">
            <p className="muted">
              Signed in as <strong>{conflict.email}</strong>. Both this account and this browser
              have saved adventure progress.
            </p>
            <div className="auth-compare">
              <div className="auth-save-card">
                <span className="eyebrow">Cloud account save</span>
                <strong>{conflict.remoteState.name || 'Unnamed hero'}</strong>
                <span className="muted">
                  Day {conflict.remoteState.day} · {conflict.remoteState.xp} XP ·{' '}
                  {conflict.remoteState.coins} coins
                </span>
              </div>
              <div className="auth-save-card">
                <span className="eyebrow">Local guest save</span>
                <strong>{conflict.localState.name || 'Unnamed hero'}</strong>
                <span className="muted">
                  Day {conflict.localState.day} · {conflict.localState.xp} XP ·{' '}
                  {conflict.localState.coins} coins
                </span>
              </div>
            </div>
            {message && (
              <p className="auth-notice" role="status">
                {message}
              </p>
            )}
            <div className="auth-actions">
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() => void onResolveConflict('keep_account')}
              >
                Use account save
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => void onResolveConflict('migrate_guest')}
              >
                Replace account with guest save
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => void onResolveConflict('stay_guest')}
              >
                Stay in guest mode
              </button>
            </div>
          </div>
        ) : !configured ? (
          <div className="auth-stack">
            <p className="muted">
              Supabase environment variables are not configured yet (`VITE_SUPABASE_URL` and
              `VITE_SUPABASE_ANON_KEY`). The game is running in Guest Mode with localStorage
              persistence.
            </p>
            <button type="button" className="primary" onClick={onClose}>
              Continue in guest mode
            </button>
          </div>
        ) : user ? (
          <div className="auth-stack">
            <div className="auth-save-card">
              <span className="eyebrow">Signed in</span>
              <strong>{user.email ?? 'Adventurer'}</strong>
              <span className="muted">
                Progress, purchases, and battle records are verified server-side.
              </span>
            </div>
            {message && (
              <p className="auth-notice" role="status">
                {message}
              </p>
            )}
            <div className="action-row" style={{ marginTop: 4 }}>
              <button type="button" className="secondary" onClick={onClose}>
                Back to game
              </button>
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={() => void onSignOut()}
              >
                <LogOut size={16} /> Sign out
              </button>
            </div>
          </div>
        ) : (
          <form className="auth-stack" onSubmit={submit}>
            <div className="auth-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                className={mode === 'login' ? 'primary' : 'secondary'}
                onClick={() => setMode('login')}
              >
                <LogIn size={16} /> Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signup'}
                className={mode === 'signup' ? 'primary' : 'secondary'}
                onClick={() => setMode('signup')}
              >
                <UserPlus size={16} /> Sign up
              </button>
            </div>
            <div>
              <label className="field-label" htmlFor="auth-email">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="hero@example.com"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="auth-password">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
              />
            </div>
            {message && (
              <p className="auth-notice" role="status">
                {message}
              </p>
            )}
            <div className="action-row" style={{ marginTop: 4 }}>
              <button type="button" className="secondary" onClick={onClose}>
                Continue as guest
              </button>
              <button
                type="submit"
                className="primary"
                disabled={busy || !email.trim() || password.length < 6}
              >
                {busy ? 'Working…' : mode === 'login' ? 'Sign in' : 'Create account'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
