import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Route as RouteIcon,
  Search,
  Star,
} from 'lucide-react';
import { Button, Chip, Panel } from '../../ui';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
const DEFAULT_CENTER = { lat: 23.2599, lng: 77.4126 }; // Bhopal, MP (KARM operations hub)

const QUICK_QUERIES = [
  'TMT steel suppliers in Bhopal',
  'Ready mix concrete plant Bhopal',
  'Heavy construction equipment rental Indore',
  'Industrial hardware market Bhopal',
];

interface PlaceMarkerData {
  id: string;
  name: string;
  address: string;
  position: { lat: number; lng: number };
  rating?: number | null;
  ratingCount?: number | null;
  googleMapsURI?: string | null;
}

interface RouteSummary {
  distanceText: string;
  durationText: string;
  destinationName: string;
}

interface GmpPolyline {
  setMap: (map: unknown | null) => void;
  setOptions: (opts: Record<string, unknown>) => void;
}

interface GmpLatLngBounds {
  extend: (point: { lat: number; lng: number }) => void;
}

interface GmpRuntime {
  maps?: {
    LatLngBounds: new () => GmpLatLngBounds;
    Polyline: new (opts: Record<string, unknown>) => GmpPolyline;
  };
}

function getGoogleMapsRuntime(): GmpRuntime['maps'] | undefined {
  return (window as unknown as { google?: GmpRuntime }).google?.maps;
}

function checkQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  if (/OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|QuotaExceededError|OverQuotaMapError/i.test(msg)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

function formatDistance(meters?: number | null): string {
  if (!meters || meters <= 0) return 'N/A';
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

function formatDuration(millis?: number | null): string {
  if (!millis || millis <= 0) return 'N/A';
  const totalMins = Math.round(millis / 60_000);
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

interface PlaceMarkerProps {
  place: PlaceMarkerData;
  selected: boolean;
  onSelect: (place: PlaceMarkerData) => void;
  onClose: () => void;
  onRouteTo: (place: PlaceMarkerData) => void;
  routing: boolean;
}

const PlaceMarkerWithInfo: React.FC<PlaceMarkerProps> = ({
  place,
  selected,
  onSelect,
  onClose,
  onRouteTo,
  routing,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.position}
        title={place.name}
        onClick={() => onSelect(place)}
      >
        <Pin
          background={selected ? '#06b6d4' : '#0f172a'}
          glyphColor={selected ? '#082f49' : '#38bdf8'}
          borderColor={selected ? '#e0f2fe' : '#38ccdc'}
        />
      </AdvancedMarker>
      {selected && marker ? (
        <InfoWindow anchor={marker} onCloseClick={onClose}>
          <div className="max-w-[240px] space-y-1.5 p-0.5 text-slate-900">
            <div className="text-xs font-bold leading-snug">{place.name}</div>
            {place.address ? <div className="text-[11px] text-slate-600">{place.address}</div> : null}
            {typeof place.rating === 'number' ? (
              <div className="flex items-center gap-1 text-[11px] font-medium text-amber-700">
                <Star size={11} className="fill-amber-400 text-amber-500" />
                <span>{place.rating.toFixed(1)}</span>
                {place.ratingCount ? <span className="text-slate-500">({place.ratingCount})</span> : null}
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={routing}
                onClick={() => onRouteTo(place)}
                className="inline-flex items-center gap-1 rounded bg-[#0d7c8f] px-2 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-[#095e6d] disabled:opacity-50"
              >
                <RouteIcon size={10} /> {routing ? 'Routing…' : 'Route here'}
              </button>
              {place.googleMapsURI ? (
                <a
                  href={place.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 underline"
                >
                  Google Maps <ExternalLink size={10} />
                </a>
              ) : null}
            </div>
          </div>
        </InfoWindow>
      ) : null}
    </>
  );
};

interface MapWorkspaceInnerProps {
  onNotify?: ((msg: string, tone?: 'info' | 'success' | 'warning') => void) | undefined;
}

const MapWorkspaceInner: React.FC<MapWorkspaceInnerProps> = ({ onNotify }) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [query, setQuery] = useState('TMT steel suppliers in Bhopal');
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number }>(DEFAULT_CENTER);
  const [hasGeo, setHasGeo] = useState(false);
  const [places, setPlaces] = useState<PlaceMarkerData[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<PlaceMarkerData | null>(null);
  const [searching, setSearching] = useState(false);
  const [routing, setRouting] = useState(false);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const polylineRef = useRef<GmpPolyline | null>(null);

  const clearRoutePolyline = useCallback(() => {
    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }
    setRouteSummary(null);
  }, []);

  useEffect(() => {
    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, []);

  const runPlaceSearch = useCallback(
    async (textQuery: string) => {
      const trimmed = textQuery.trim();
      if (!trimmed) return;
      if (!placesLib?.Place) {
        setError('Google Maps Places library is still loading. Try again in a moment.');
        return;
      }
      setSearching(true);
      setError(null);
      clearRoutePolyline();

      try {
        const PlaceClass = placesLib.Place as unknown as {
          searchByText: (req: Record<string, unknown>) => Promise<{
            places?: Array<{
              id?: string;
              displayName?: string;
              formattedAddress?: string;
              location?: { lat: () => number; lng: () => number } | { lat: number; lng: number };
              rating?: number | null;
              userRatingCount?: number | null;
              googleMapsURI?: string | null;
            }>;
          }>;
        };

        const response = await PlaceClass.searchByText({
          textQuery: trimmed,
          fields: [
            'id',
            'displayName',
            'formattedAddress',
            'location',
            'rating',
            'userRatingCount',
            'googleMapsURI',
          ],
          locationBias: userLocation,
          maxResultCount: 10,
        });

        const found: PlaceMarkerData[] = [];
        for (const p of response.places ?? []) {
          if (!p.location) continue;
          const lat = typeof p.location.lat === 'function' ? p.location.lat() : p.location.lat;
          const lng = typeof p.location.lng === 'function' ? p.location.lng() : p.location.lng;
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          found.push({
            id: p.id || `${lat},${lng}`,
            name: p.displayName || 'Unnamed Place',
            address: p.formattedAddress || '',
            position: { lat, lng },
            rating: p.rating ?? null,
            ratingCount: p.userRatingCount ?? null,
            googleMapsURI: p.googleMapsURI ?? null,
          });
        }

        setPlaces(found);
        setSelectedPlace(found[0] ?? null);

        if (map && found.length > 0) {
          const gm = getGoogleMapsRuntime();
          if (gm?.LatLngBounds) {
            const bounds = new gm.LatLngBounds();
            for (const item of found) bounds.extend(item.position);
            map.fitBounds(bounds as never, 56);
          } else {
            map.panTo(found[0]!.position);
          }
        } else if (found.length === 0) {
          setError('No matching Google Maps places found for that query.');
        }
      } catch (err) {
        checkQuotaError(err);
        setError(err instanceof Error ? err.message : 'Google Places search failed.');
      } finally {
        setSearching(false);
      }
    },
    [clearRoutePolyline, map, placesLib, userLocation],
  );

  const computeRouteTo = useCallback(
    async (destination: PlaceMarkerData) => {
      if (!routesLib || !map) {
        setError('Routes library is loading.');
        return;
      }
      setRouting(true);
      setError(null);
      clearRoutePolyline();

      try {
        const RouteClass = (routesLib as unknown as {
          Route?: {
            computeRoutes: (req: Record<string, unknown>) => Promise<{
              routes?: Array<{
                distanceMeters?: number;
                durationMillis?: number;
                path?: Array<{ lat: number; lng: number } | unknown>;
                viewport?: GmpLatLngBounds;
                createPolylines?: () => GmpPolyline[];
              }>;
            }>;
          };
        }).Route;

        if (!RouteClass?.computeRoutes) {
          throw new Error('Google Maps Routes API (New) is not available in this browser session.');
        }

        const { routes } = await RouteClass.computeRoutes({
          origin: userLocation,
          destination: destination.position,
          travelMode: 'DRIVING',
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
        });

        const first = routes?.[0];
        if (!first) {
          throw new Error('No drivable route found between origin and selected site.');
        }

        const gm = getGoogleMapsRuntime();
        let poly: GmpPolyline | null = null;
        if (typeof first.createPolylines === 'function') {
          const lines = first.createPolylines();
          poly = lines[0] ?? null;
          if (poly) {
            poly.setOptions({ strokeColor: '#38ccdc', strokeOpacity: 0.92, strokeWeight: 5 });
            poly.setMap(map);
          }
        } else if (first.path && first.path.length > 0 && gm?.Polyline) {
          poly = new gm.Polyline({
            path: first.path,
            strokeColor: '#38ccdc',
            strokeOpacity: 0.92,
            strokeWeight: 5,
            map,
          });
        }
        polylineRef.current = poly;

        if (first.viewport) {
          map.fitBounds(first.viewport as never, 48);
        } else if (gm?.LatLngBounds) {
          const bounds = new gm.LatLngBounds();
          bounds.extend(userLocation);
          bounds.extend(destination.position);
          map.fitBounds(bounds as never, 56);
        }

        setRouteSummary({
          distanceText: formatDistance(first.distanceMeters),
          durationText: formatDuration(first.durationMillis),
          destinationName: destination.name,
        });
        onNotify?.(`Route computed to ${destination.name}.`, 'success');
      } catch (err) {
        checkQuotaError(err);
        setError(err instanceof Error ? err.message : 'Route computation failed.');
      } finally {
        setRouting(false);
      }
    },
    [clearRoutePolyline, map, onNotify, routesLib, userLocation],
  );

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(next);
        setHasGeo(true);
        map?.panTo(next);
        map?.setZoom(13);
        onNotify?.('Centered map on your live GPS coordinates.', 'info');
      },
      (geoErr) => {
        setError(`Location access unavailable: ${geoErr.message}`);
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--k-t3)]"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void runPlaceSearch(query);
              }
            }}
            placeholder="Search real suppliers, plants, logistics hubs, or sites via Google Places…"
            className="w-full rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] py-2.5 pl-9 pr-3 text-[12px] text-[var(--k-t1)] placeholder:text-[var(--k-t3)] focus:border-[var(--k-cyan)] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="primary" onClick={() => void runPlaceSearch(query)} disabled={searching || !placesLib}>
            {searching ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
            Search Places
          </Button>
          <Button onClick={handleUseCurrentLocation}>
            <Compass size={13} /> {hasGeo ? 'GPS Active' : 'My Location'}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_QUERIES.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => {
              setQuery(preset);
              void runPlaceSearch(preset);
            }}
            className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1 text-[11px] text-[var(--k-t2)] transition-colors hover:border-[var(--k-cyan)]/40 hover:text-[var(--k-t1)]"
          >
            {preset}
          </button>
        ))}
      </div>

      {error ? (
        <div className="rounded-xl border border-[var(--k-rose)]/35 bg-[var(--k-rose)]/10 px-3.5 py-2.5 text-[11.5px] text-[var(--k-t1)]">
          {error}
        </div>
      ) : null}

      {routeSummary ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--k-cyan)]/35 bg-[var(--k-cyan-soft)] px-3.5 py-2.5 text-[11.5px]">
          <div className="flex items-center gap-2">
            <Navigation size={14} className="text-[var(--k-cyan)]" />
            <span>
              Driving route to <strong>{routeSummary.destinationName}</strong>: {routeSummary.distanceText} ·{' '}
              {routeSummary.durationText}
            </span>
          </div>
          <Button size="sm" onClick={clearRoutePolyline}>
            Clear Route
          </Button>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <div className="h-[430px] w-full overflow-hidden rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)]">
          <GoogleMap
            defaultCenter={DEFAULT_CENTER}
            defaultZoom={11}
            mapId="DEMO_MAP_ID"
            gestureHandling="greedy"
            disableDefaultUI={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          >
            <AdvancedMarker position={userLocation} title={hasGeo ? 'Your Location' : 'Origin Hub (Bhopal)'}>
              <Pin background="#6d4aff" glyphColor="#ffffff" borderColor="#c4b5fd" />
            </AdvancedMarker>
            {places.map((place) => (
              <PlaceMarkerWithInfo
                key={place.id}
                place={place}
                selected={selectedPlace?.id === place.id}
                onSelect={(p) => {
                  setSelectedPlace(p);
                  map?.panTo(p.position);
                }}
                onClose={() => setSelectedPlace(null)}
                onRouteTo={(p) => void computeRouteTo(p)}
                routing={routing}
              />
            ))}
          </GoogleMap>
        </div>

        <div className="flex max-h-[430px] flex-col overflow-hidden rounded-2xl border border-[var(--k-line)] bg-[var(--k-inset)]">
          <div className="flex items-center justify-between border-b border-[var(--k-line)] px-3.5 py-2.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--k-t2)]">
              Verified Places ({places.length})
            </span>
            <Chip tone="cyan">Places API (New)</Chip>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {places.length === 0 ? (
              <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center text-[11.5px] text-[var(--k-t3)]">
                <MapPin size={22} className="mb-2 opacity-60" />
                <p>Run a search above to plot live Google Maps places and compute driving routes.</p>
              </div>
            ) : (
              places.map((place) => {
                const isSelected = selectedPlace?.id === place.id;
                return (
                  <div
                    key={place.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      isSelected
                        ? 'border-[var(--k-cyan)]/50 bg-[var(--k-cyan-soft)]'
                        : 'border-[var(--k-line)] bg-[var(--k-panel-solid)] hover:border-[var(--k-line-strong)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlace(place);
                        map?.panTo(place.position);
                        map?.setZoom(14);
                      }}
                      className="w-full text-left"
                    >
                      <div className="text-[12px] font-semibold text-[var(--k-t1)]">{place.name}</div>
                      {place.address ? (
                        <div className="mt-0.5 text-[10.5px] text-[var(--k-t3)]">{place.address}</div>
                      ) : null}
                    </button>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--k-amber)]">
                        {typeof place.rating === 'number' ? (
                          <>
                            <Star size={11} className="fill-current" />
                            <span>{place.rating.toFixed(1)}</span>
                            {place.ratingCount ? (
                              <span className="text-[var(--k-t3)]">({place.ratingCount})</span>
                            ) : null}
                          </>
                        ) : (
                          <span className="text-[var(--k-t3)]">No rating yet</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button size="sm" onClick={() => void computeRouteTo(place)} disabled={routing}>
                          <RouteIcon size={11} /> Route
                        </Button>
                        {place.googleMapsURI ? (
                          <a
                            href={place.googleMapsURI}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--k-line)] px-2 py-1 text-[10px] font-medium text-[var(--k-cyan)] hover:border-[var(--k-cyan)]/40"
                          >
                            Maps <ExternalLink size={10} />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const GoogleMapsExplorer: React.FC<{
  onNotify?: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  if (!MAPS_API_KEY) {
    return (
      <Panel className="space-y-2 p-5">
        <div className="text-[13px] font-bold text-[var(--k-t1)]">Google Maps API Key Not Active</div>
        <p className="text-[12px] text-[var(--k-t2)]">
          Set <code>VITE_GOOGLE_MAPS_API_KEY</code> in the environment configuration to load interactive Maps, Places, and Routes.
        </p>
      </Panel>
    );
  }

  return (
    <Panel className="space-y-4 p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-bold text-[var(--k-t1)]">Interactive Site &amp; Supplier Map</h3>
          <p className="text-[11.5px] text-[var(--k-t3)]">
            Powered by Google Maps Platform JavaScript API, Places API (New), and Routes API.
          </p>
        </div>
        <Chip tone="cyan">Live Geospatial</Chip>
      </div>
      <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
        <MapWorkspaceInner onNotify={onNotify} />
      </APIProvider>
    </Panel>
  );
};
