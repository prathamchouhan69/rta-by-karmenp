import React, { useState } from 'react';
import { Lock, Unlock, ShieldCheck } from 'lucide-react';
import { useRouter } from '../router';
import { Button, Chip, Panel } from '../ui';

const LOCK_KEY = 'rta_lock_state_v1';
const PIN_KEY = 'rta_lock_pin_v1';

export const LockScreen: React.FC = () => {
  const { navigate } = useRouter();
  const [pin, setPin] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const storedPin = typeof window !== 'undefined' ? window.localStorage.getItem(PIN_KEY) || '2700' : '2700';

  const handleUnlock = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!pin.trim() || pin.trim() === storedPin) {
      window.localStorage.setItem(LOCK_KEY, 'unlocked');
      setMessage(null);
      navigate('today');
      return;
    }
    setMessage('Passcode did not match. Default practice PIN is 2700 (or leave blank to unlock practice desk).');
  };

  const handleLock = () => {
    window.localStorage.setItem(LOCK_KEY, 'locked');
    setMessage('Workspace marked locked on this device.');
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
          Quick screen privacy for accounting &amp; Zoho Books sessions. Hardware Face ID requires Safari WebAuthn passkeys or a native iOS wrapper.
        </p>

        <div className="mt-3 flex justify-center">
          <Chip tone="violet"><ShieldCheck size={11} /> Local device privacy screen</Chip>
        </div>

        <form onSubmit={handleUnlock} className="mt-5 space-y-3 text-left">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--k-t3)]">
            Operator PIN (practice default: 2700)
          </label>
          <input
            type="password"
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="Enter PIN or tap Unlock"
            className="w-full rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5 text-center k-mono text-[16px] tracking-[0.25em] text-[var(--k-t1)]"
          />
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
      </Panel>
    </div>
  );
};
