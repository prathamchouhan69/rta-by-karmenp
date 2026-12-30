import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

/**
 * ṚTA by KARM — PROPRIETARY KARM SVG ICONOGRAPHY (UK English).
 * Every glyph is drawn from the KARM logo grammar on a 24×24 optical grid:
 *   - a left vertical spine at x=6.7 (logo stem 28/100),
 *   - 60°-family forks rising and falling to terminal nodes (logo 28,50→72,26 / 45,44→72,74),
 *   - 5px corner radius (logo rx=24/100), 1.85px round strokes, tiny terminal dots.
 * No Material Icons, Font Awesome, Lucide, Feather, Ionicons, emoji or stock packs.
 */
export type KarmIconName =
  | 'karm' | 'tasks' | 'projects' | 'approvals' | 'documents' | 'files' | 'messages'
  | 'notifications' | 'analytics' | 'charts' | 'finance' | 'invoices' | 'payments' | 'zoho'
  | 'customers' | 'suppliers' | 'hr' | 'attendance' | 'transport' | 'sites' | 'inventory'
  | 'reports' | 'search' | 'filters' | 'settings' | 'profile' | 'security' | 'offline'
  | 'sync' | 'error' | 'warning' | 'success' | 'flux' | 'lifeScanning'
  | 'back' | 'forward' | 'chevronDown' | 'chevronUp' | 'close' | 'add' | 'remove' | 'check'
  | 'refresh' | 'share' | 'trash' | 'lock' | 'key' | 'shieldCheck' | 'cloudOffline'
  | 'sparkles' | 'google' | 'backspace' | 'closeCircle' | 'info' | 'calendar' | 'clock'
  | 'map' | 'route' | 'bank' | 'wallet' | 'trend' | 'layers' | 'grid' | 'list' | 'home'
  | 'eye' | 'edit' | 'download' | 'upload' | 'camera' | 'link' | 'external' | 'help'
  | 'logout' | 'theme' | 'bolt' | 'leaf' | 'network' | 'pulse' | 'hex' | 'spiral';

export type KarmIconState =
  | 'default' | 'hover' | 'active' | 'pressed' | 'selected' | 'disabled'
  | 'loading' | 'error' | 'warning' | 'success' | 'flux-thinking' | 'flux-responding';

export interface KarmIconProps {
  name: KarmIconName;
  size?: number;
  color?: string;
  state?: KarmIconState;
  /** Accessible name for meaningful icons. Omit only for purely decorative glyphs beside text. */
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const SW = 1.85;

/** Shared KARM stem + forks primitive, reused across the family for unmistakable lineage. */
const Stem = ({ short = false }: { short?: boolean }) => (
  <Path d={short ? 'M6.7 7.6 V16.4' : 'M6.7 5.6 V18.4'} />
);

const ForkUp = () => <Path d="M6.7 12 L17.3 6.2" />;
const ForkDown = () => <Path d="M10.8 10.6 L17.3 17.8" />;
const Nodes = ({ y1 = 6.2, y2 = 17.8, x = 17.3 }: { y1?: number; y2?: number; x?: number }) => (
  <>
    <Circle cx={x} cy={y1} r="1.15" fill="currentColor" stroke="none" />
    <Circle cx={x} cy={y2} r="1.15" fill="currentColor" stroke="none" />
  </>
);

/** Original glyph definitions. Each represents a real RTA object, status, workflow or action. */
export const KARM_GLYPHS: Record<KarmIconName, React.ReactElement> = {
  karm: <><Stem /><ForkUp /><ForkDown /><Nodes /></>,
  tasks: <><Path d="M6.7 5.8 V18.2 M6.7 12 L17.3 6.2 M10.8 10.6 L17.3 17.8" /><Rect x="15.2" y="4.4" width="4.4" height="4.4" rx="1.3" /></>,
  projects: <><Path d="M4.2 18.8 V5.2 H11.4 L13.2 7.4 H19.8 V18.8 Z" /><Path d="M8 13.6 L11.6 10.2 L14.2 12.4 L18.2 9" /><Circle cx="18.2" cy="9" r="1" fill="currentColor" stroke="none" /></>,
  approvals: <><Path d="M5 7.4 L12 4.2 L19 7.4 V13.6 C19 17 15.9 19.4 12 20.4 C8.1 19.4 5 17 5 13.6 Z" /><Path d="M9 12.4 L11.4 14.8 L15.6 10" /></>,
  documents: <><Path d="M5.2 3.8 H14.2 L18.8 8.4 V20.2 H5.2 Z" /><Path d="M14.2 3.8 V8.4 H18.8" /><Path d="M8.4 13.2 H15.6 M8.4 16.4 H13.2" /></>,
  files: <><Path d="M4.2 8.2 V5.2 C4.2 4.5 4.7 4 5.4 4 H10.2 L12.2 6.2 H18.6 C19.3 6.2 19.8 6.7 19.8 7.4 V18.8 C19.8 19.5 19.3 20 18.6 20 H5.4 C4.7 20 4.2 19.5 4.2 18.8 Z" /><Path d="M8.2 12.6 H15.8" /></>,
  messages: <><Path d="M4 6.4 C4 5.2 5 4.2 6.2 4.2 H17.8 C19 4.2 20 5.2 20 6.4 V15 C20 16.2 19 17.2 17.8 17.2 H10.8 L6.4 20.2 V17.2 H6.2 C5 17.2 4 16.2 4 15 Z" /><Path d="M8.6 10.6 H15.4 M8.6 13.4 H12.6" /></>,
  notifications: <><Path d="M12 4.2 C8.6 4.2 6.4 6.8 6.4 10.2 V14 L4.6 16.4 H19.4 L17.6 14 V10.2 C17.6 6.8 15.4 4.2 12 4.2 Z" /><Path d="M10.2 18.8 C10.6 19.8 11.2 20.2 12 20.2 C12.8 20.2 13.4 19.8 13.8 18.8" /><Circle cx="18.6" cy="5.4" r="1.5" fill="currentColor" stroke="none" /></>,
  analytics: <><Path d="M4 19.6 H20" /><Path d="M6.6 16 V11.8 M11.4 16 V7.4 M16.2 16 V9.6" /><Path d="M6.6 11.8 L11.4 7.4 L16.2 9.6 L19.6 5.4" /><Circle cx="19.6" cy="5.4" r="1.1" fill="currentColor" stroke="none" /></>,
  charts: <><Path d="M4.2 19.6 H19.8" /><Path d="M5.6 15.2 L9.8 11.4 L13.4 13.6 L18.4 6.2" /><Circle cx="18.4" cy="6.2" r="1.2" fill="currentColor" stroke="none" /><Path d="M17.4 15.8 A3.2 3.2 0 1 1 17 9.6" /></>,
  finance: <><Stem /><ForkUp /><ForkDown /><Path d="M4.4 19.6 H19.6" /><Nodes /></>,
  invoices: <><Path d="M5 4.2 H19 V19.8 L16.4 18.2 L13.8 19.8 L11.2 18.2 L8.6 19.8 L5 18.4 Z" /><Path d="M8.2 8.4 H15.8 M8.2 11.6 H13.4" /><Circle cx="16" cy="14.4" r="1.2" fill="currentColor" stroke="none" /></>,
  payments: <><Rect x="3.8" y="6" width="16.4" height="12" rx="3" /><Path d="M3.8 10.2 H20.2" /><Path d="M7.4 14.4 H11.4" /></>,
  zoho: <><Path d="M12 3.8 L19.2 7.8 V16.2 L12 20.2 L4.8 16.2 V7.8 Z" /><Path d="M9 9.4 L12 15 L15 9.4" /></>,
  customers: <><Circle cx="9.6" cy="8.4" r="3" /><Path d="M4.4 19.2 C4.4 15.6 6.6 13.6 9.6 13.6 C12.6 13.6 14.8 15.6 14.8 19.2" /><Path d="M16.4 6.7 L17.3 5.8 L18.2 6.7 L17.3 7.6 Z" /><Path d="M17.3 7.6 V13.4" /></>,
  suppliers: <><Path d="M4.4 8.4 L12 4.2 L19.6 8.4 V15.6 L12 19.8 L4.4 15.6 Z" /><Path d="M4.4 8.4 L12 12.2 L19.6 8.4 M12 12.2 V19.8" /></>,
  hr: <><Circle cx="8" cy="8" r="2.6" /><Circle cx="16.2" cy="8.6" r="2.1" /><Path d="M3.8 18.8 C3.8 15.4 5.6 13.6 8 13.6 C10.4 13.6 12.2 15.4 12.2 18.8" /><Path d="M14.2 18.8 C14.2 16 15.2 14.4 16.6 14.4 C18.4 14.4 19.8 16.2 19.8 18.8" /></>,
  attendance: <><Circle cx="12" cy="12" r="8" /><Path d="M12 7.4 V12.2 L15.4 14.2" /><Path d="M12 3.6 V5.2" /></>,
  transport: <><Path d="M3.8 15.2 V9.4 C3.8 8 4.8 7 6.2 7 H17.8 C19.2 7 20.2 8 20.2 9.4 V15.2" /><Path d="M3.8 15.2 H20.2 V18 H3.8 Z" /><Circle cx="7.4" cy="18" r="1.3" fill="currentColor" stroke="none" /><Circle cx="16.6" cy="18" r="1.3" fill="currentColor" stroke="none" /></>,
  sites: <><Path d="M3.6 19.6 H20.4" /><Path d="M5.6 19.6 V9.4 L11.6 5.2 L17.6 9.4 V19.6" /><Path d="M9.6 19.6 V13.6 H13.6 V19.6" /></>,
  inventory: <><Path d="M4.2 8.2 L12 4.2 L19.8 8.2 V15.8 L12 19.8 L4.2 15.8 Z" /><Path d="M4.2 8.2 L12 12.2 L19.8 8.2 M12 12.2 V19.8 M8.1 6.2 L15.9 10.2" /></>,
  reports: <><Rect x="5" y="4.2" width="14" height="15.6" rx="2.4" /><Path d="M8.4 8.4 H15.6 M8.4 11.6 H15.6 M8.4 14.8 H12.8" /><Circle cx="16.2" cy="16.6" r="1.2" fill="currentColor" stroke="none" /></>,
  search: <><Circle cx="10.6" cy="10.6" r="5.8" /><Path d="M15 15 L19.8 19.8" /></>,
  filters: <><Path d="M4.2 6.4 H19.8 L14.4 12.4 V18.4 L9.6 20 V12.4 Z" /></>,
  settings: <><Path d="M12 3.8 L13.2 5.6 L15.6 5 L16.2 7.4 L18.8 8.2 L18 10.6 L19.8 12 L18 13.4 L18.8 15.8 L16.2 16.6 L15.6 19 L13.2 18.4 L12 20.2 L10.8 18.4 L8.4 19 L7.8 16.6 L5.2 15.8 L6 13.4 L4.2 12 L6 10.6 L5.2 8.2 L7.8 7.4 L8.4 5 L10.8 5.6 Z" /><Circle cx="12" cy="12" r="2.5" /></>,
  profile: <><Circle cx="12" cy="8.4" r="3.4" /><Path d="M5.2 19.6 C5.2 15.6 8 13.2 12 13.2 C16 13.2 18.8 15.6 18.8 19.6" /></>,
  security: <><Path d="M12 3.8 L19 7 V12.8 C19 16.6 16 19.2 12 20.4 C8 19.2 5 16.6 5 12.8 V7 Z" /><Path d="M9.4 11.8 L11.4 13.8 L15 10" /></>,
  offline: <><Path d="M4.4 8.6 C7.8 5.6 16.2 5.6 19.6 8.6" /><Path d="M7.4 11.8 C9.8 9.8 14.2 9.8 16.6 11.8" /><Circle cx="12" cy="16.2" r="1.4" fill="currentColor" stroke="none" /><Path d="M3.8 4 L20.2 20" /></>,
  sync: <><Path d="M18.8 9.2 A7 7 0 0 0 6.2 8.4" /><Path d="M5.2 14.8 A7 7 0 0 0 17.8 15.6" /><Path d="M18.6 5.8 V9.6 H14.8 M5.4 18.2 V14.4 H9.2" /></>,
  error: <><Circle cx="12" cy="12" r="8.2" /><Path d="M9.4 9.4 L14.6 14.6 M14.6 9.4 L9.4 14.6" /></>,
  warning: <><Path d="M12 4 L20.4 18.8 H3.6 Z" /><Path d="M12 9.4 V13.8" /><Circle cx="12" cy="16.4" r="0.9" fill="currentColor" stroke="none" /></>,
  success: <><Circle cx="12" cy="12" r="8.2" /><Path d="M8.2 12.2 L10.8 14.8 L15.8 9.4" /></>,
  flux: <><Stem /><ForkUp /><ForkDown /><Nodes /><Path d="M4 9.6 A8.4 8.4 0 0 1 8.6 4.4" /></>,
  lifeScanning: <><Circle cx="12" cy="12" r="8.2" /><Path d="M4.6 12 H8.2 L10 8.6 L12.4 15.4 L14.2 12 H19.4" /></>,
  back: <><Path d="M14.6 5.4 L8 12 L14.6 18.6" /></>,
  forward: <><Path d="M9.4 5.4 L16 12 L9.4 18.6" /></>,
  chevronDown: <><Path d="M6.4 9.6 L12 15.2 L17.6 9.6" /></>,
  chevronUp: <><Path d="M6.4 14.4 L12 8.8 L17.6 14.4" /></>,
  close: <><Path d="M6 6 L18 18 M18 6 L6 18" /></>,
  add: <><Path d="M12 5.2 V18.8 M5.2 12 H18.8" /></>,
  remove: <><Path d="M5.2 12 H18.8" /></>,
  check: <><Path d="M5 12.4 L9.6 17 L19 7" /></>,
  refresh: <><Path d="M18.4 10.4 A6.8 6.8 0 1 0 17.6 15.2" /><Path d="M18.8 5.8 V10.6 H14" /></>,
  share: <><Circle cx="17.4" cy="6" r="2" /><Circle cx="6.6" cy="12" r="2" /><Circle cx="17.4" cy="18" r="2" /><Path d="M8.4 11 L15.6 7 M8.4 13 L15.6 17" /></>,
  trash: <><Path d="M5.2 7.4 H18.8 M9.4 7.4 V5 H14.6 V7.4 M7 7.4 L8 19.6 H16 L17 7.4" /></>,
  lock: <><Rect x="5.4" y="10.4" width="13.2" height="9.4" rx="2.4" /><Path d="M8.4 10.4 V7.8 A3.6 3.6 0 0 1 15.6 7.8 V10.4" /><Circle cx="12" cy="15" r="1" fill="currentColor" stroke="none" /></>,
  key: <><Circle cx="8.6" cy="9.6" r="3.2" /><Path d="M11 11.8 L19 19.8 M15.8 16.6 L18 14.4" /></>,
  shieldCheck: <><Path d="M12 3.8 L19 7 V12.8 C19 16.6 16 19.2 12 20.4 C8 19.2 5 16.6 5 12.8 V7 Z" /><Path d="M9.2 12.2 L11.2 14.2 L15 10.2" /></>,
  cloudOffline: <><Path d="M7.6 17.2 H17.4 A3.4 3.4 0 0 0 17.8 10.5 A5.2 5.2 0 0 0 8 9.4 A3.9 3.9 0 0 0 7.6 17.2 Z" /><Path d="M4 4 L20 20" /></>,
  sparkles: <><Path d="M12 4.2 L13.6 9.4 L18.8 11 L13.6 12.6 L12 17.8 L10.4 12.6 L5.2 11 L10.4 9.4 Z" /><Circle cx="18.4" cy="17.6" r="1.2" fill="currentColor" stroke="none" /></>,
  google: <><Path d="M19.2 12.4 C19.2 11.8 19.1 11.2 19 10.6 H12 V14.2 H16.1 C15.9 15.2 15.2 16 14.2 16.6 V18.8 H16.9 C18.5 17.3 19.2 15.1 19.2 12.4 Z" /><Path d="M12 19.8 C14.1 19.8 15.9 19.1 17.2 17.9 L14.5 15.8 C13.8 16.3 13 16.6 12 16.6 C10.1 16.6 8.5 15.4 7.9 13.7 H5.1 V15.9 C6.4 18.4 9 19.8 12 19.8 Z" /><Path d="M7.9 13.7 C7.8 13.1 7.7 12.5 7.7 12 C7.7 11.5 7.8 10.9 7.9 10.3 V8.1 H5.1 C4.4 9.2 4 10.5 4 12 C4 13.5 4.4 14.8 5.1 15.9 L7.9 13.7 Z" /><Path d="M12 7.4 C13 7.4 13.9 7.8 14.6 8.4 L17 6 C15.7 4.9 14 4.2 12 4.2 C9 4.2 6.4 5.6 5.1 8.1 L7.9 10.3 C8.5 8.6 10.1 7.4 12 7.4 Z" /></>,
  backspace: <><Path d="M8.4 5.4 H19.6 C20.2 5.4 20.6 5.8 20.6 6.4 V17.6 C20.6 18.2 20.2 18.6 19.6 18.6 H8.4 L3.4 12 Z" /><Path d="M11.4 9.8 L16.2 14.2 M16.2 9.8 L11.4 14.2" /></>,
  closeCircle: <><Circle cx="12" cy="12" r="8.2" /><Path d="M9.4 9.4 L14.6 14.6 M14.6 9.4 L9.4 14.6" /></>,
  info: <><Circle cx="12" cy="12" r="8.2" /><Path d="M12 11 V16" /><Circle cx="12" cy="8" r="0.9" fill="currentColor" stroke="none" /></>,
  calendar: <><Rect x="4.2" y="5.8" width="15.6" height="14" rx="2.4" /><Path d="M4.2 10 H19.8 M8.4 3.8 V7.4 M15.6 3.8 V7.4" /><Circle cx="9" cy="14" r="1" fill="currentColor" stroke="none" /><Circle cx="13.2" cy="14" r="1" fill="currentColor" stroke="none" /></>,
  clock: <><Circle cx="12" cy="12" r="8.2" /><Path d="M12 7.4 V12.2 L15.6 14.2" /></>,
  map: <><Path d="M3.8 6.4 L9.2 4.2 L14.8 6.4 L20.2 4.2 V17.8 L14.8 19.8 L9.2 17.8 L3.8 19.8 Z" /><Path d="M9.2 4.2 V17.8 M14.8 6.4 V19.8" /></>,
  route: <><Circle cx="6.2" cy="6.4" r="2" /><Circle cx="17.8" cy="17.6" r="2" /><Path d="M6.2 8.4 V13.2 C6.2 15.4 8 16.6 10.2 16.6 H15.8" /><Path d="M17.8 15.6 V10.8 C17.8 8.6 16 7.4 13.8 7.4 H8.2" /></>,
  bank: <><Path d="M3.8 9.6 L12 4.4 L20.2 9.6 Z" /><Path d="M5.8 10.6 V18 M10 10.6 V18 M14 10.6 V18 M18.2 10.6 V18 M3.8 19.8 H20.2" /></>,
  wallet: <><Rect x="4" y="6.4" width="16" height="12" rx="2.6" /><Path d="M4 10.4 H20" /><Circle cx="16.4" cy="14.8" r="1.2" fill="currentColor" stroke="none" /></>,
  trend: <><Path d="M4.4 17.6 L9.6 12.4 L13.2 15 L19.6 7.4" /><Path d="M15.4 7.4 H19.6 V11.6" /></>,
  layers: <><Path d="M12 4.2 L20 8.4 L12 12.6 L4 8.4 Z" /><Path d="M4 12.6 L12 16.8 L20 12.6 M4 16.4 L12 20.4 L20 16.4" /></>,
  grid: <><Rect x="4.2" y="4.2" width="6.2" height="6.2" rx="1.5" /><Rect x="13.6" y="4.2" width="6.2" height="6.2" rx="1.5" /><Rect x="4.2" y="13.6" width="6.2" height="6.2" rx="1.5" /><Rect x="13.6" y="13.6" width="6.2" height="6.2" rx="1.5" /></>,
  list: <><Circle cx="5.4" cy="7" r="1" fill="currentColor" stroke="none" /><Circle cx="5.4" cy="12" r="1" fill="currentColor" stroke="none" /><Circle cx="5.4" cy="17" r="1" fill="currentColor" stroke="none" /><Path d="M9 7 H19 M9 12 H19 M9 17 H19" /></>,
  home: <><Path d="M3.8 11 L12 4.2 L20.2 11 V19.8 H3.8 Z" /><Path d="M9.6 19.8 V14.2 H14.4 V19.8" /></>,
  eye: <><Path d="M2.8 12 C5.4 7.6 8.6 6 12 6 C15.4 6 18.6 7.6 21.2 12 C18.6 16.4 15.4 18 12 18 C8.6 18 5.4 16.4 2.8 12 Z" /><Circle cx="12" cy="12" r="2.6" /></>,
  edit: <><Path d="M4.2 19.8 H8.4 L19 9.2 L15 5.2 L4.2 16 Z" /><Path d="M13.2 7 L17 10.8" /></>,
  download: <><Path d="M12 4.2 V15 M8.2 11.4 L12 15.2 L15.8 11.4 M4.6 18.8 H19.4" /></>,
  upload: <><Path d="M12 15.2 V4.4 M8.2 8.2 L12 4.4 L15.8 8.2 M4.6 18.8 H19.4" /></>,
  camera: <><Path d="M4 8.4 C4 7.4 4.8 6.6 5.8 6.6 H8.6 L10 4.6 H14 L15.4 6.6 H18.2 C19.2 6.6 20 7.4 20 8.4 V17.4 C20 18.4 19.2 19.2 18.2 19.2 H5.8 C4.8 19.2 4 18.4 4 17.4 Z" /><Circle cx="12" cy="12.8" r="3" /></>,
  link: <><Path d="M10 14 L14 10" /><Path d="M8.6 11.2 L6.8 13 C5.2 14.6 5.2 17 6.8 18.6 C8.4 20.2 10.8 20.2 12.4 18.6 L14.2 16.8" /><Path d="M15.4 12.8 L17.2 11 C18.8 9.4 18.8 7 17.2 5.4 C15.6 3.8 13.2 3.8 11.6 5.4 L9.8 7.2" /></>,
  external: <><Path d="M13.4 5 H19 V10.6 M19 5 L11.6 12.4" /><Path d="M17.2 14 V18.4 C17.2 19 16.7 19.5 16.1 19.5 H5.6 C5 19.5 4.5 19 4.5 18.4 V7.9 C4.5 7.3 5 6.8 5.6 6.8 H10" /></>,
  help: <><Circle cx="12" cy="12" r="8.2" /><Path d="M9.6 9.6 C9.6 8 10.6 7.2 12 7.2 C13.4 7.2 14.4 8 14.4 9.4 C14.4 10.8 12 11.2 12 13.2" /><Circle cx="12" cy="16.2" r="0.9" fill="currentColor" stroke="none" /></>,
  logout: <><Path d="M14.4 5.4 H18.2 C19 5.4 19.6 6 19.6 6.8 V17.2 C19.6 18 19 18.6 18.2 18.6 H14.4" /><Path d="M10.8 8.4 L14.4 12 L10.8 15.6 M14.4 12 H4.6" /></>,
  theme: <><Circle cx="12" cy="12" r="8.2" /><Path d="M12 3.8 A8.2 8.2 0 0 1 12 20.2 Z" fill="currentColor" stroke="none" /></>,
  bolt: <><Path d="M13.4 3.6 L6.8 13.2 H11.6 L10.6 20.4 L17.2 10.8 H12.4 Z" /></>,
  leaf: <><Path d="M5 19 C5 10 10.4 5 19.6 4.4 C19.6 13.6 14.6 19 5 19 Z" /><Path d="M5 19 L14.6 9.4" /></>,
  network: <><Circle cx="6" cy="6.4" r="2" /><Circle cx="18" cy="6.4" r="2" /><Circle cx="12" cy="18" r="2" /><Path d="M7.8 7.4 L10.8 16 M16.2 7.4 L13.2 16 M8 6.4 H16" /></>,
  pulse: <><Path d="M3.4 12 H7.8 L10 7.4 L13.2 16.6 L15.4 12 H20.6" /></>,
  hex: <><Path d="M12 3.8 L19 7.8 V16.2 L12 20.2 L5 16.2 V7.8 Z" /><Path d="M8.6 9.6 L12 14 L15.4 9.6" /></>,
  spiral: <><Path d="M12 12 C12 10.4 14.4 10.4 14.4 12 C14.4 14.2 10.8 14.8 9.4 13 C7.6 10.8 9.4 7.2 12.4 7.2 C16.4 7.2 18.6 11.4 17 15.2" /></>,
};

/** Icon name mapping from retired Ionicons names, used during migration. */
export const IONICON_TO_KARM: Record<string, KarmIconName> = {
  'checkmark-circle': 'success',
  'chevron-forward': 'forward',
  sparkles: 'sparkles',
  'sparkles-outline': 'sparkles',
  close: 'close',
  'close-circle': 'closeCircle',
  refresh: 'refresh',
  'sync-outline': 'sync',
  'cloud-offline-outline': 'cloudOffline',
  add: 'add',
  'warning-outline': 'warning',
  'notifications-outline': 'notifications',
  'lock-closed-outline': 'lock',
  'lock-closed': 'lock',
  'backspace-outline': 'backspace',
  'shield-checkmark': 'shieldCheck',
  'logo-google': 'google',
  'alert-circle': 'error',
  'key-outline': 'key',
  'trash-outline': 'trash',
  'checkbox-outline': 'tasks',
  'share-outline': 'share',
  'search-outline': 'search',
  'arrow-forward': 'forward',
};

export const KARM_ICON_NAMES = Object.keys(KARM_GLYPHS) as KarmIconName[];

const useReducedMotion = (): boolean => {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (active) setReduced(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => { active = false; sub.remove(); };
  }, []);
  return reduced;
};

export const KarmIcon: React.FC<KarmIconProps> = ({
  name, size = 20, color = 'currentColor', state = 'default', label, style, testID,
}) => {
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (reduced || (state !== 'loading' && state !== 'flux-thinking')) {
      pulse.stopAnimation();
      pulse.setValue(1);
      return;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.62, duration: 620, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 620, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse, reduced, state]);

  const opacity = state === 'disabled' ? 0.38 : state === 'pressed' ? 0.75 : 1;
  const strokeColor = color === 'currentColor' ? '#a9b8ff' : color;
  const selected = state === 'selected';

  return (
    <Animated.View
      style={[
        styles.frame,
        { width: size, height: size, opacity: state === 'loading' || state === 'flux-thinking' ? pulse : opacity },
        selected && styles.selected,
        style,
      ]}
      accessible={Boolean(label)}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      importantForAccessibility={label ? 'auto' : 'no-hide-descendants'}
      testID={testID}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24" color={strokeColor}>
        <G fill="none" stroke={strokeColor} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
        {state === 'error' ? <G fill="none" stroke={strokeColor} strokeWidth="2.2" strokeLinecap="round"><Path d="M4.4 4.4 L19.6 19.6" /></G> : null}
        {state === 'warning' || state === 'success' || state === 'flux-responding' ? <Circle cx="19.4" cy="4.6" r="2.1" fill={strokeColor} stroke="none" /> : null}
        {state === 'loading' ? <G fill="none" stroke={strokeColor} strokeWidth="1.3" strokeLinecap="round"><Path d="M19.6 7.2 A8 8 0 0 1 16.8 17.6" /></G> : null}
      </Svg>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  frame: { alignItems: 'center', justifyContent: 'center' },
  selected: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(169, 184, 255, 0.42)',
    backgroundColor: 'rgba(169, 184, 255, 0.12)',
  },
});

export default KarmIcon;
