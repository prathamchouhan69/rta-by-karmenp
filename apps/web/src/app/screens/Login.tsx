import React, { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Palette,
  Signal,
  Sparkles,
  Waves,
} from 'lucide-react';
import { useAuth, type ZohoKeySignInInput } from '../auth';
import { useRouter } from '../router';
import { useApp } from '../../context/AppContext';
import { cx } from '../format';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { KarmLogoParticle } from '../components/KarmLogoParticle';
import { ZohoKeySignInForm } from '../components/ZohoKeySignInForm';

export const LoginScreen: React.FC = () => {
  const { login, loginWithZohoKeys, loginWithGoogle, enterDemo, error, busy, clearError } = useAuth();
  const { navigate } = useRouter();
  const { themeMode, setThemeMode, reducedMotion } = useApp();
  const studio = themeMode === 'studio' || themeMode === 'day';
  const [authTab, setAuthTab] = useState<'code' | 'zoho'>('code');
  const [code, setCode] = useState('');
  const [showCode, setShowCode] = useState(false);

  const submitZohoKeys = async (input: ZohoKeySignInInput) => {
    try {
      await loginWithZohoKeys(input);
      navigate('today');
    } catch {
      /* error is surfaced by the auth context */
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!code.trim()) {
      return;
    }
    try {
      await login(code.trim());
      navigate('today');
    } catch {
      /* error is surfaced by the auth context */
    }
  };

  const setTheme = (mode: 'signal' | 'studio') => {
    setThemeMode(mode);
  };

  return (
    <div
      className={cx(
        'relative min-h-screen w-full overflow-hidden',
        studio ? 'bg-[#f2f5fa] text-[#0f172a]' : 'bg-[#0c1018] text-[#eef3fc]',
      )}
      data-login-theme={studio ? 'studio' : 'signal'}
    >
      {/* atmospheric field */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="k-orb left-[-12%] top-[-16%] h-[540px] w-[540px]"
          style={{ background: studio ? 'rgba(92,46,214,0.14)' : 'rgba(110, 76, 224,0.24)' }}
        />
        <div
          className="k-orb right-[22%] top-[24%] h-[420px] w-[420px]"
          style={{ background: studio ? 'rgba(40,69,184,0.12)' : 'rgba(61,91,224,0.22)' }}
        />
        <div
          className="k-orb bottom-[-20%] left-[24%] h-[520px] w-[520px]"
          style={{ background: studio ? 'rgba(22,18,51,0.05)' : 'rgba(56, 204, 220,0.1)' }}
        />
        <div
          className="absolute left-1/2 top-1/2 h-[76vw] max-h-[1100px] w-[76vw] max-w-[1100px] -translate-x-1/2 -translate-y-1/2 rounded-full border opacity-40"
          style={{ borderColor: studio ? 'rgba(22,18,51,0.08)' : 'rgba(214,210,255,0.09)' }}
        />
        <div
          className="absolute left-1/2 top-1/2 h-[56vw] max-h-[820px] w-[56vw] max-w-[820px] -translate-x-1/2 -translate-y-1/2 rounded-full border opacity-30"
          style={{ borderColor: studio ? 'rgba(92,46,214,0.14)' : 'rgba(157, 134, 245,0.16)' }}
        />
        <div
          className="absolute left-1/2 top-1/2 h-[38vw] max-h-[560px] w-[38vw] max-w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full border opacity-30"
          style={{ borderColor: studio ? 'rgba(40,69,184,0.1)' : 'rgba(56, 204, 220,0.14)' }}
        />
        <div className="k-scanline" />
      </div>

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-[1680px] flex-col">
        {/* top bar */}
        <header className="flex items-center justify-between px-5 py-5 md:px-10 md:py-7">
          <div className="flex items-center gap-3">
            <div
              className={cx(
                'flex h-12 w-12 items-center justify-center rounded-[15px] border',
                studio
                  ? 'border-[#0f172a]/15 bg-[#0f172a]'
                  : 'border-white/15 bg-[#121622]/85',
              )}
              title="Touch or hover to wake KARM emblem particles"
            >
              {reducedMotion ? (
                <img src="/karm-symbol-white.png" alt="ṚTA by KARM" className="h-7 w-7 object-contain" />
              ) : (
                <KarmLogoParticle size={44} onInteraction />
              )}
            </div>
            <div className="leading-none">
              <div className={cx('k-brand text-[16px]', studio ? 'text-[#0f172a]' : 'text-[#eef3fc]')}>
                ṚTA <span className="k-brand-by opacity-65">by</span> KARM
              </div>
              <div className={cx('mt-1 k-mono text-[10px] font-semibold uppercase tracking-[0.16em]', studio ? 'text-[#0d7c8f]' : 'text-[#9d86f5]')}>
                living business OS
              </div>
            </div>
          </div>

          <div className={cx('flex items-center gap-1 rounded-full border p-1', studio ? 'border-[#0f172a]/12 bg-[#ffffff]/90' : 'border-white/12 bg-[#121622]/78')}>
            <button
              onClick={() => setTheme('signal')}
              className={cx(
                'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold tracking-[-0.008em] transition-[transform,opacity,background-color,border-color,color,box-shadow]',
                !studio ? 'bg-gradient-to-r from-[#42d4e2] to-[#25b0c2] text-[#05141a] font-bold' : 'text-[#526079] hover:text-[#0f172a]',
              )}
            >
              <Signal size={12} />
              Signal
            </button>
            <button
              onClick={() => setTheme('studio')}
              className={cx(
                'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold tracking-[-0.008em] transition-[transform,opacity,background-color,border-color,color,box-shadow]',
                studio ? 'bg-[#5a42c4] text-[#ffffff]' : 'text-[#7e8ca6] hover:text-[#eef3fc]',
              )}
            >
              <Palette size={12} />
              Studio
            </button>
          </div>
        </header>

        <div className="grid flex-1 grid-cols-1 lg:grid-cols-[1.08fr_0.92fr]">
          {/* Editorial panel */}
          <section className="relative flex flex-col justify-between px-5 pb-8 pt-2 md:px-10 lg:px-14 lg:pb-12 lg:pt-6">
            <div className="max-w-[760px]">
              <div className="flex items-center gap-2">
                <span className={cx('h-px w-8', studio ? 'bg-[#5a42c4]' : 'bg-[#9d86f5]')} />
                <span className={cx('k-mono text-[11px] font-semibold uppercase tracking-[0.18em]', studio ? 'text-[#5a42c4]' : 'text-[#9d86f5]')}>
                  {studio ? 'A living universe of work' : 'A living business operating system'}
                </span>
              </div>

              {studio ? (
                <h1 className="k-display mt-7 text-[clamp(2.85rem,6vw,5.4rem)] leading-[0.95] tracking-[-0.042em] text-[#0f172a]">
                  Work, as
                  <br />
                  a living
                  <br />
                  <span className="k-serif-italic font-normal tracking-[-0.004em] text-[#5a42c4]">universe.</span>
                </h1>
              ) : (
                <h1 className="k-display mt-7 text-[clamp(2.65rem,5.5vw,5rem)] leading-[0.96] tracking-[-0.04em] text-[#eef3fc]">
                  See the signal.
                  <br />
                  Make the decision.
                  <br />
                  <span className="k-serif-italic font-normal tracking-[-0.004em] text-[#9d86f5]">Move the work.</span>
                </h1>
              )}

              <p
                className={cx(
                  'mt-7 max-w-[540px] text-[14.5px] leading-[1.72] md:text-[15.5px]',
                  studio ? 'text-[#334155]' : 'text-[#b8c4d9]',
                )}
              >
                {studio
                  ? 'Tasks grow, rivers flow, gates open. Everything you do is a visible, connected system — and Flux is the quiet intelligence inside it.'
                  : 'Finance, projects, tasks, documents and operations — connected through one calm intelligence layer for Indian industrial businesses.'}
              </p>

              <div className="mt-7 flex flex-wrap gap-2.5">
                {['Zoho Books ledger', 'Living project system', 'Flux intelligence'].map((item) => (
                  <span
                    key={item}
                    className={cx(
                      'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium tracking-[-0.005em]',
                      studio
                        ? 'border-[#0f172a]/12 bg-[#ffffff]/85 text-[#334155]'
                        : 'border-white/12 bg-[#121622]/74 text-[#b8c4d9]',
                    )}
                  >
                    <span className={cx('h-1 w-1 rounded-full', studio ? 'bg-[#5a42c4]' : 'bg-[#38ccdc]')} />
                    {item}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-12 flex flex-col gap-5 lg:mt-0">
              <blockquote
                className={cx(
                  'max-w-[500px] border-l pl-4',
                  studio ? 'border-[#5a42c4]/32' : 'border-[#9d86f5]/35',
                )}
              >
                <p className={cx('k-editorial-quote text-[20px] md:text-[23px]', studio ? 'text-[#1d1840]' : 'text-[#f3ecff]')}>
                  {studio
                    ? '“A river never fights the rock; it carves through it with persistent gentle grace.”'
                    : '“The order that makes motion meaningful is not imposed. It is recognised.”'}
                </p>
                <footer className={cx('mt-2 k-mono text-[10.5px] font-medium uppercase tracking-[0.14em]', studio ? 'text-[#526079]' : 'text-[#7e8ca6]')}>
                  {studio ? 'Nature’s law of momentum · KARM × Tesla field' : 'Ṛta · the living order · KARM field note 001'}
                </footer>
              </blockquote>

              <div className={cx('flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px] font-medium', studio ? 'text-[#334155]' : 'text-[#7e8ca6]')}>
                <span className="flex items-center gap-1.5">
                  <Check size={11} className={studio ? 'text-[#0d7c8f]' : 'text-[#38ccdc]'} /> Zoho Books connected
                </span>
                <span className="flex items-center gap-1.5">
                  <Check size={11} className={studio ? 'text-[#0d7c8f]' : 'text-[#38ccdc]'} /> Google Workspace ready
                </span>
                <span className="flex items-center gap-1.5">
                  <Sparkles size={11} className={studio ? 'text-[#5a42c4]' : 'text-[#9d86f5]'} /> Flux intelligence in context
                </span>
              </div>
            </div>
          </section>

          {/* Auth panel */}
          <section
            className={cx(
              'relative flex items-center justify-center border-t px-5 py-10 lg:border-l lg:border-t-0 lg:px-10',
              studio ? 'border-[#0f172a]/10 bg-[#ffffff]/76' : 'border-white/10 bg-[#090a0f]/74',
            )}
          >
            <div className="w-full max-w-[430px]">
              <div className="mb-7 flex items-center justify-between">
                <div>
                  <div className={cx('k-mono text-[10.5px] font-semibold uppercase tracking-[0.18em]', studio ? 'text-[#5a42c4]' : 'text-[#9d86f5]')}>
                    Secure workspace
                  </div>
                  <h2 className={cx('font-display mt-2 text-[33px] sm:text-[36px] font-extrabold leading-[1.05] tracking-[-0.036em]', studio ? 'text-[#0f172a]' : 'text-[#eef3fc]')}>
                    {studio ? 'Enter the studio' : 'Welcome back'}
                  </h2>
                </div>
                <div
                  className={cx(
                    'flex h-11 w-11 items-center justify-center rounded-full border',
                    studio ? 'border-[#5a42c4]/24 bg-[#5a42c4]/10 text-[#5a42c4]' : 'border-[#9d86f5]/30 bg-[#6e4ce0]/18 text-[#9d86f5]',
                  )}
                >
                  <LockKeyhole size={17} />
                </div>
              </div>

              <p className={cx('text-[13.5px] leading-[1.65]', studio ? 'text-[#3d4554]' : 'text-[#b7c0cf]')}>
                {authTab === 'zoho'
                  ? 'Sign in directly with your Zoho Books API keys to verify your organization and unlock the live ledger immediately.'
                  : 'Use the owner setup code supplied by your organisation, or switch to Zoho keys to connect your live books.'}
              </p>

              <div
                role="tablist"
                aria-label="Sign-in method"
                className={cx(
                  'mt-5 grid grid-cols-2 gap-1 rounded-[12px] border p-1',
                  studio ? 'border-[#0f172a]/12 bg-[#f2f5fa]/85' : 'border-white/12 bg-[#0c1018]/75',
                )}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'code'}
                  onClick={() => {
                    setAuthTab('code');
                    if (error) clearError();
                  }}
                  className={cx(
                    'flex min-h-[36px] items-center justify-center gap-1.5 rounded-[9px] text-[12px] font-semibold transition-[transform,opacity,background-color,border-color,color,box-shadow]',
                    authTab === 'code'
                      ? studio
                        ? 'bg-[#ffffff] text-[#0f172a] shadow-sm'
                        : 'bg-[#171c2c] text-[#eef3fc] shadow-sm ring-1 ring-white/12'
                      : studio
                        ? 'text-[#526079] hover:text-[#0f172a]'
                        : 'text-[#7e8ca6] hover:text-[#eef3fc]',
                  )}
                >
                  <LockKeyhole size={13} />
                  Setup code
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'zoho'}
                  data-testid="login-tab-zoho-keys"
                  onClick={() => {
                    setAuthTab('zoho');
                    if (error) clearError();
                  }}
                  className={cx(
                    'flex min-h-[36px] items-center justify-center gap-1.5 rounded-[9px] text-[12px] font-semibold transition-[transform,opacity,background-color,border-color,color,box-shadow]',
                    authTab === 'zoho'
                      ? studio
                        ? 'bg-[#ffffff] text-[#0d7c8f] shadow-sm'
                        : 'bg-[#171c2c] text-[#38ccdc] shadow-sm ring-1 ring-[#38ccdc]/30'
                      : studio
                        ? 'text-[#526079] hover:text-[#0f172a]'
                        : 'text-[#7e8ca6] hover:text-[#eef3fc]',
                  )}
                >
                  <KeyRound size={13} />
                  Zoho keys
                </button>
              </div>

              {authTab === 'zoho' ? (
                <div className="mt-5">
                  <ZohoKeySignInForm
                    tone={studio ? 'login-studio' : 'login-signal'}
                    busy={busy}
                    error={error}
                    onClearError={clearError}
                    onSubmit={submitZohoKeys}
                  />
                </div>
              ) : (
                <form onSubmit={submit} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="workspace-code" className={cx('mb-2 block text-[12.5px] font-semibold tracking-[-0.005em]', studio ? 'text-[#334155]' : 'text-[#b8c4d9]')}>
                      Workspace setup code
                    </label>
                    <div className="relative">
                      <input
                        id="workspace-code"
                        type={showCode ? 'text' : 'password'}
                        value={code}
                        onChange={(event) => {
                          setCode(event.target.value);
                          if (error) clearError();
                        }}
                        autoComplete="current-password"
                        placeholder="Enter secure code"
                        className={cx(
                          'h-[52px] w-full rounded-[13px] border bg-transparent px-4 pr-12 text-[14px] outline-none transition-[transform,opacity,background-color,border-color,color,box-shadow]',
                          studio
                            ? 'border-[#0f172a]/16 bg-[#ffffff] text-[#0f172a] placeholder:text-[#7b76a1] focus:border-[#5a42c4]/65 focus:ring-4 focus:ring-[#5a42c4]/12'
                            : 'border-white/15 bg-[#0c1018]/78 text-[#eef3fc] placeholder:text-[#5f6d87] focus:border-[#38ccdc]/70 focus:ring-4 focus:ring-[#6e4ce0]/18',
                        )}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? 'login-error' : undefined}
                      />
                      <button
                        type="button"
                        onClick={() => setShowCode((value) => !value)}
                        className={cx('absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5', studio ? 'text-[#526079] hover:text-[#0f172a]' : 'text-[#7e8ca6] hover:text-[#eef3fc]')}
                        aria-label={showCode ? 'Hide setup code' : 'Show setup code'}
                      >
                        {showCode ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>

                  {error ? (
                    <div
                      id="login-error"
                      role="alert"
                      className={cx(
                        'rounded-xl border px-3.5 py-2.5 text-[12.5px] font-medium leading-[1.5]',
                        studio ? 'border-[#b81441]/22 bg-[#b81441]/5 text-[#b81441]' : 'border-[#d9637c]/28 bg-[#d9637c]/10 text-[#d9637c]',
                      )}
                    >
                      {error}
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={busy || !code.trim()}
                    className={cx(
                      'flex h-[52px] w-full items-center justify-between rounded-[13px] px-5 text-[13.5px] font-bold tracking-[-0.012em] transition-[transform,opacity,background-color,border-color,color,box-shadow] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40',
                      studio
                        ? 'bg-gradient-to-r from-[#0d7c8f] to-[#5a42c4] text-[#ffffff] shadow-[0_10px_28px_rgba(40,69,184,0.24)] hover:from-[#1d338f] hover:to-[#461fb0]'
                        : 'bg-gradient-to-r from-[#42d4e2] to-[#25b0c2] text-[#05141a] shadow-[0_10px_28px_rgba(47,204,209,0.28)] hover:from-[#5ce0ec] hover:to-[#32c0d2]',
                    )}
                  >
                    <span>{busy ? 'Verifying workspace…' : 'Enter workspace'}</span>
                    <ArrowRight size={16} />
                  </button>
                </form>
              )}

              <div className="my-5 flex items-center gap-3">
                <span className={cx('h-px flex-1', studio ? 'bg-[#0f172a]/12' : 'bg-white/12')} />
                <span className={cx('k-mono text-[10.5px] font-medium uppercase tracking-[0.18em]', studio ? 'text-[#526079]' : 'text-[#5f6d87]')}>or</span>
                <span className={cx('h-px flex-1', studio ? 'bg-[#0f172a]/12' : 'bg-white/12')} />
              </div>

              <div className="mb-3">
                <GoogleSignInButton
                  busy={busy}
                  className="w-full"
                  onClick={() => {
                    void loginWithGoogle()
                      .then(() => navigate('workspace'))
                      .catch(() => {});
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  enterDemo();
                  navigate('today');
                }}
                className={cx(
                  'group flex w-full items-center justify-between rounded-[13px] border px-4 py-3.5 text-left transition-[transform,opacity,background-color,border-color,color,box-shadow]',
                  studio
                    ? 'border-[#0f172a]/12 bg-[#ffffff]/90 hover:border-[#5a42c4]/35 hover:bg-[#ffffff]'
                    : 'border-white/12 bg-[#090a0f]/65 hover:border-[#9d86f5]/38 hover:bg-[#171c2c]/80',
                )}
              >
                <div>
                  <div className={cx('text-[13px] font-bold tracking-[-0.01em]', studio ? 'text-[#0f172a]' : 'text-[#eef3fc]')}>Explore demo workspace</div>
                  <div className={cx('mt-0.5 text-[11.5px]', studio ? 'text-[#526079]' : 'text-[#7e8ca6]')}>
                    Sample data is clearly labelled throughout.
                  </div>
                </div>
                <ArrowUpRight
                  size={16}
                  className={cx('transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5', studio ? 'text-[#5a42c4]' : 'text-[#9d86f5]')}
                />
              </button>

              <div className={cx('mt-6 flex items-start gap-2 text-[11.5px] leading-[1.6]', studio ? 'text-[#526079]' : 'text-[#5f6d87]')}>
                <Waves size={13} className="mt-0.5 shrink-0" />
                <span>
                  Protected by automatic session locking and encrypted local safeguards. Live accounting writes always require a human approval inside the workspace.
                </span>
              </div>

              <div className={cx('mt-8 flex items-center justify-between border-t pt-4 text-[10.5px]', studio ? 'border-[#0f172a]/10 text-[#526079]' : 'border-white/10 text-[#5f6d87]')}>
                <span className="k-mono uppercase tracking-[0.12em]">ṚTA OS 2.4</span>
                <span className="k-mono uppercase tracking-[0.12em]">Bhopal · IST</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default LoginScreen;
