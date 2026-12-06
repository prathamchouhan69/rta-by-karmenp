import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Compass, ExternalLink, Globe, Loader2, Map as MapIcon, MapPin, Save, Search } from 'lucide-react';
import { Button, Chip, Panel } from '../../ui';
import { auth } from '../../../lib/firebase';
import { saveInsightToFirestore } from '../../../lib/firestore-sync';
import {
  aiSuiteClient,
  type MapsGroundingPlace,
  type WebGroundingSource,
} from '../../../lib/ai-suite-client';
import { GoogleMapsExplorer } from './GoogleMapsExplorer';

type GroundingMode = 'interactive-map' | 'maps-grounding' | 'search-grounding';

const SEARCH_PRESETS = [
  'Latest Fe500D TMT steel market price Madhya Pradesh India',
  'NHAI highway EPC tender policy updates India 2026',
  'RBI repo rate commercial infrastructure working capital outlook',
];

const MAPS_PRESETS = [
  'Top rated industrial steel and cement suppliers near Bhopal with high customer reviews',
  'Best heavy construction equipment rental depots around Indore and Bhopal',
  'Nearest weighbridge and logistics transport hubs on Bhopal–Indore highway',
];

export const MapsAndGroundingPanel: React.FC<{
  notify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ notify }) => {
  const [mode, setMode] = useState<GroundingMode>('interactive-map');
  const [fbUser, setFbUser] = useState<User | null>(() => auth.currentUser);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => setFbUser(u));
  }, []);

  // Google Search Grounding state
  const [searchQuery, setSearchQuery] = useState(SEARCH_PRESETS[0]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchAnswer, setSearchAnswer] = useState<{ text: string; sources: WebGroundingSource[] } | null>(null);

  // Google Maps Grounding state
  const [mapsQuery, setMapsQuery] = useState(MAPS_PRESETS[0]);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | undefined>({
    latitude: 23.2599,
    longitude: 77.4126,
  });
  const [mapsLoading, setMapsLoading] = useState(false);
  const [mapsError, setMapsError] = useState<string | null>(null);
  const [mapsAnswer, setMapsAnswer] = useState<{ text: string; places: MapsGroundingPlace[] } | null>(null);

  const runSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? searchQuery).trim();
    if (!q || searchLoading) return;
    setSearchLoading(true);
    setSearchError(null);
    try {
      const res = await aiSuiteClient.runSearchGrounding(q, 'Indian EPC & infrastructure business operating system');
      setSearchAnswer({ text: res.text, sources: res.sources });
      notify(`Loaded Google Search grounded answer with ${res.sources.length} sources.`, 'success');
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Google Search grounding failed.');
    } finally {
      setSearchLoading(false);
    }
  };

  const runMapsGrounding = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? mapsQuery).trim();
    if (!q || mapsLoading) return;
    setMapsLoading(true);
    setMapsError(null);
    try {
      const res = await aiSuiteClient.runMapsGrounding(q, coords);
      setMapsAnswer({ text: res.text, places: res.places });
      notify(`Loaded Google Maps grounded insights (${res.places.length} linked places).`, 'success');
    } catch (err) {
      setMapsError(err instanceof Error ? err.message : 'Google Maps grounding failed.');
    } finally {
      setMapsLoading(false);
    }
  };

  const detectLocation = () => {
    if (!navigator.geolocation) {
      notify('Geolocation is not supported in this browser.', 'warning');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        notify('Updated Maps Grounding coordinates to your live location.', 'info');
      },
      (err) => notify(`Location unavailable: ${err.message}`, 'warning'),
      { timeout: 8000 },
    );
  };

  const saveGrounded = async (kind: 'search' | 'maps', title: string, summary: string) => {
    try {
      await saveInsightToFirestore({ kind, title, summary, model: 'gemini-4-hydrogen' });
      notify('Saved grounded intelligence to Firestore.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sign in with Google in AI & Research Lab to save.', 'warning');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setMode('interactive-map')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            mode === 'interactive-map'
              ? 'border-[var(--k-cyan)]/50 bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
              : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]'
          }`}
        >
          <MapIcon size={13} /> Interactive Google Maps
        </button>
        <button
          type="button"
          onClick={() => setMode('maps-grounding')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            mode === 'maps-grounding'
              ? 'border-[var(--k-cyan)]/50 bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
              : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]'
          }`}
        >
          <MapPin size={13} /> Google Maps Grounding
        </button>
        <button
          type="button"
          onClick={() => setMode('search-grounding')}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            mode === 'search-grounding'
              ? 'border-[var(--k-cyan)]/50 bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
              : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]'
          }`}
        >
          <Globe size={13} /> Google Search Grounding
        </button>
      </div>

      {mode === 'interactive-map' ? <GoogleMapsExplorer onNotify={notify} /> : null}

      {mode === 'maps-grounding' ? (
        <Panel className="space-y-4 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-[var(--k-t1)]">Gemini with Google Maps Data</h3>
              <p className="text-[11.5px] text-[var(--k-t3)]">
                Location-aware answers grounded in real Google Maps places and reviews via <code>gemini-4-hydrogen</code> + <code>googleMaps</code>.
              </p>
            </div>
            <Chip tone="cyan">
              {coords ? `${coords.latitude.toFixed(3)}, ${coords.longitude.toFixed(3)}` : 'Global'}
            </Chip>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={mapsQuery}
              onChange={(e) => setMapsQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void runMapsGrounding();
                }
              }}
              placeholder="Ask about places, suppliers, routes, or local infrastructure…"
              className="flex-1 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5 text-[12px] text-[var(--k-t1)] focus:border-[var(--k-cyan)] focus:outline-none"
            />
            <div className="flex items-center gap-2 shrink-0">
              <Button onClick={detectLocation}>
                <Compass size={13} /> Use GPS
              </Button>
              <Button variant="primary" onClick={() => void runMapsGrounding()} disabled={mapsLoading}>
                {mapsLoading ? <Loader2 size={13} className="animate-spin" /> : <MapPin size={13} />}
                Ask Maps AI
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MAPS_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setMapsQuery(preset);
                  void runMapsGrounding(preset);
                }}
                className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1 text-[11px] text-[var(--k-t2)] hover:border-[var(--k-cyan)]/40 hover:text-[var(--k-t1)]"
              >
                {preset}
              </button>
            ))}
          </div>

          {mapsError ? (
            <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose)]/10 px-3.5 py-2.5 text-[11.5px] text-[var(--k-t1)]">
              {mapsError}
            </div>
          ) : null}

          {mapsAnswer ? (
            <div className="space-y-3 rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--k-cyan)]">
                  Grounded Maps Response
                </span>
                {fbUser ? (
                  <Button
                    size="sm"
                    onClick={() => void saveGrounded('maps', `Maps: ${mapsQuery.slice(0, 80)}`, mapsAnswer.text)}
                  >
                    <Save size={12} /> Save to Firestore
                  </Button>
                ) : null}
              </div>
              <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--k-t1)]">
                {mapsAnswer.text}
              </p>

              {mapsAnswer.places.length > 0 ? (
                <div className="space-y-2 border-t border-[var(--k-line)] pt-3">
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[var(--k-t3)]">
                    Verified Google Maps Sources ({mapsAnswer.places.length})
                  </div>
                  <div className="grid gap-2 md:grid-cols-2">
                    {mapsAnswer.places.map((p) => (
                      <div
                        key={p.uri}
                        className="rounded-xl border border-[var(--k-line)] bg-[var(--k-panel-solid)] p-3 text-[11.5px]"
                      >
                        <a
                          href={p.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 font-semibold text-[var(--k-cyan)] hover:underline"
                        >
                          <MapPin size={12} /> {p.title} <ExternalLink size={11} />
                        </a>
                        {p.reviewSnippets.length > 0 ? (
                          <ul className="mt-1.5 space-y-1 text-[10.5px] text-[var(--k-t3)]">
                            {p.reviewSnippets.slice(0, 2).map((snip, idx) => (
                              <li key={idx}>
                                “{snip.text}”{' '}
                                {snip.uri ? (
                                  <a
                                    href={snip.uri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[var(--k-cyan)] underline"
                                  >
                                    Review
                                  </a>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </Panel>
      ) : null}

      {mode === 'search-grounding' ? (
        <Panel className="space-y-4 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[14px] font-bold text-[var(--k-t1)]">Gemini with Live Google Search</h3>
              <p className="text-[11.5px] text-[var(--k-t3)]">
                Real-time web-grounded market, commodity, and policy answers with clickable citations via <code>gemini-4-hydrogen</code> + <code>googleSearch</code>.
              </p>
            </div>
            <Chip tone="violet">Live Web Citations</Chip>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void runSearch();
                }
              }}
              placeholder="Ask about live prices, regulations, news, or market benchmarks…"
              className="flex-1 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3.5 py-2.5 text-[12px] text-[var(--k-t1)] focus:border-[var(--k-cyan)] focus:outline-none"
            />
            <Button variant="primary" onClick={() => void runSearch()} disabled={searchLoading}>
              {searchLoading ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
              Search Grounded AI
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SEARCH_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setSearchQuery(preset);
                  void runSearch(preset);
                }}
                className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1 text-[11px] text-[var(--k-t2)] hover:border-[var(--k-cyan)]/40 hover:text-[var(--k-t1)]"
              >
                {preset}
              </button>
            ))}
          </div>

          {searchError ? (
            <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose)]/10 px-3.5 py-2.5 text-[11.5px] text-[var(--k-t1)]">
              {searchError}
            </div>
          ) : null}

          {searchAnswer ? (
            <div className="space-y-3 rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[var(--k-cyan)]">
                  Grounded Web Answer
                </span>
                {fbUser ? (
                  <Button
                    size="sm"
                    onClick={() =>
                      void saveGrounded('search', `Search: ${searchQuery.slice(0, 80)}`, searchAnswer.text)
                    }
                  >
                    <Save size={12} /> Save to Firestore
                  </Button>
                ) : null}
              </div>
              <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--k-t1)]">
                {searchAnswer.text}
              </p>

              {searchAnswer.sources.length > 0 ? (
                <div className="space-y-2 border-t border-[var(--k-line)] pt-3">
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[var(--k-t3)]">
                    Web Grounding Sources ({searchAnswer.sources.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {searchAnswer.sources.map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--k-line)] bg-[var(--k-panel-solid)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--k-cyan)] hover:border-[var(--k-cyan)]/45"
                      >
                        <Globe size={11} />
                        <span className="max-w-[220px] truncate">{src.title}</span>
                        <ExternalLink size={10} />
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
};
