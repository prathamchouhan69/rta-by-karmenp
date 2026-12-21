import React, { useState } from 'react';
import { Lock, Unlock, ShieldCheck } from 'lucide-react';
import { useRouter } from '../router';
import { Button, Chip, Panel } from '../ui';

const LOCK_KEY = 'rta_lock_state_v1';
const PIN_KEY = 'rta_lock_pin_v1';

export const LockScreen: React.FC = () => {
  const { navigate } = useRouter();
  const [pin, setPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [storedPin, setStoredPin] = useState<string>(() =>
    typeof window !== 'undefined' ? window.localStorage.getItem(PIN_KEY) || '' : '',
  );
  const [message, setMessage] = useState<string | null>(null);
  const [configuring, setConfiguring] = useState(false);

  const handleUnlock = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!storedPin || pin.trim() === storedPin) {
      window.localStorage.setItem(LOCK_KEY, 'unlocked');
      setMessage(null);
      navigate('today');
      return;
    }
    setMessage('PIN did not match the privacy PIN saved on this device.');
  };

  const handleLock = () => {
    window.localStorage.setItem(LOCK_KEY, 'locked');
    setMessage(
      storedPin
        ? 'Workspace marked locked on this device.'
        : 'Workspace locked. Set a local PIN below if you want passcode protection on this browser.',
    );
  };

  const handleSavePin = () => {
    const cleaned = newPin.trim();
    if (cleaned.length > 0 && cleaned.length < 4) {
      setMessage('Use at least 4 digits, or leave empty to clear the local PIN.');
      return;
    }
    if (cleaned) {
      window.localStorage.setItem(PIN_KEY, cleaned);
      setStoredPin(cleaned);
      setMessage('Local privacy PIN saved on this device only.');
    } else {
      window.localStorage.removeItem(PIN_KEY);
      setStoredPin('');
      setMessage('Local privacy PIN cleared.');
    }
    setNewPin('');
    setConfiguring(false);
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center py-10">
      <Panel className="w-full p-6 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--k-cyan)]/30 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]">
          <Lock size={24} />
        </div>
        <h1 className="mt-4 k-title text-[21px] text-[var(--k-t1)]">
          <span className="k-brand text-[0.88em]">ṚTA <span className="k-brand-by">by</span> KARM</span> · Operator Lock
        </h1>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--k-t3)]">
          Local screen privacy for accounting &amp; Zoho Books sessions. This is not server authentication or hardware Face ID.
        </p>

        <div className="mt-3 flex justify-center">
          <Chip tone="violet">
            <ShieldCheck size={11} /> {storedPin ? 'Local PIN enabled' : 'No local PIN set'}
          </Chip>
        </div>

        <form onSubmit={handleUnlock} className="mt-5 space-y-3 text-left">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--k-t3)]">
            {storedPin ? 'Enter device PIN to unlock' : 'No PIN required — tap Unlock or set one below'}
          </label>
          {storedPin ? (
            <input
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="w-full rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5 text-center k-mono text-[16px] tracking-[0.25em] text-[var(--k-t1)]"
            />
          ) : null}
          {message ? <p className="text-[11.5px] text-[var(--k-amber)]">{message}</p> : null}
          <div className="flex gap-2">
            <Button type="button" onClick={handleLock} className="flex-1 justify-center">
              <Lock size={13} /> Lock now
            </Button>
            <Button type="submit" variant="primary" className="flex-1 justify-center">
              <Unlock size={13} /> Unlock desk
            </Button>
          </div>
        </form>

        <div className="mt-4 border-t border-[var(--k-line)] pt-3 text-left">
          {!configuring ? (
            <button
              type="button"
              onClick={() => setConfiguring(true)}
              className="text-[11.5px] font-semibold text-[var(--k-cyan)] hover:underline"
            >
              {storedPin ? 'Change or remove local PIN' : 'Set a local device PIN'}
            </button>
          ) : (
            <div className="space-y-2">
              <input
                type="password"
                inputMode="numeric"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="New 4–8 digit PIN (blank clears)"
                className="w-full rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-center k-mono text-[14px] tracking-[0.2em] text-[var(--k-t1)]"
              />
              <div className="flex gap-2">
                <Button type="button" size="sm" onClick={() => setConfiguring(false)} className="flex-1 justify-center">
                  Cancel
                </Button>
                <Button type="button" size="sm" variant="primary" onClick={handleSavePin} className="flex-1 justify-center">
                  Save PIN
                </Button>
              </div>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
};

