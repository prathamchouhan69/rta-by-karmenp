import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  Invoice, Bill, BankTransaction, Project, Task, FileItem,
  Vehicle, Employee, ClientAccount, AppNotification,
  INITIAL_INVOICES, INITIAL_BILLS, INITIAL_BANK_TRANSACTIONS,
  INITIAL_PROJECTS, INITIAL_TASKS, INITIAL_FILES,
  INITIAL_VEHICLES, INITIAL_EMPLOYEES, INITIAL_CLIENTS, INITIAL_NOTIFICATIONS
} from '../data/mockData';
import { REFERENCES, ReferenceItem } from '../data/references';
import { CHARTS, ChartItem } from '../data/charts';
import { globalGovernor } from '../motion/governor';

export type ScreenType =
  | 'dashboard' | 'now' | 'ledger' | 'harvest' | 'routes' | 'terrain' | 'gates' | 'aura' | 'ecosystems' | 'world'
  | 'login' | 'home' | 'business_os' | 'nature_library' | 'reference_detail' | 'my_selections'
  | 'projects' | 'project_detail' | 'tasks' | 'task_detail' | 'accounting' | 'invoice_detail'
  | 'files' | 'file_detail' | 'transportation' | 'fleet_detail' | 'human_resources' | 'employee_detail'
  | 'relationships' | 'client_detail' | 'charts_library' | 'chart_detail' | 'notifications' | 'search' | 'settings' | 'lock' | 'selftest' | 'flux-ai';

export type ThemeMode = 'night' | 'classic' | 'day' | 'signal' | 'studio';

export interface AppContextType {
  currentScreen: ScreenType;
  activeEntityId: string | null;
  navigateTo: (screen: ScreenType, entityId?: string | null) => void;
  goBack: () => void;
  screenHistory: { screen: ScreenType; entityId?: string | null }[];
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  isLocked: boolean;
  setIsLocked: (locked: boolean) => void;
  isStarfishOpen: boolean;
  setIsStarfishOpen: (open: boolean) => void;
  zohoScanState: 'idle' | 'scanning' | 'syncing' | 'completed' | 'error';
  lastZohoScanTime: string;
  triggerZohoLiveScan: () => Promise<void>;
  invoices: Invoice[];
  bills: Bill[];
  bankTransactions: BankTransaction[];
  projects: Project[];
  tasks: Task[];
  files: FileItem[];
  vehicles: Vehicle[];
  employees: Employee[];
  clients: ClientAccount[];
  notifications: AppNotification[];
  clearNotifications: () => void;
  updateInvoiceStatus: (id: string, status: Invoice['status']) => void;
  updateTaskStatus: (id: string, status: Task['status']) => void;
  rebalanceTasksWithAntColony: () => void;
  restoreFileVersionWithJellyfish: (fileId: string, versionNum: number) => void;
  reconcileBankTransaction: (id: string) => void;
  exportToGoogleSheets: (sheetName: string, data: object[]) => void;
  syncWithGoogleCalendar: (taskId: string) => void;
  savedSelections: { references: number[]; charts: number[] };
  toggleSaveReference: (num: number) => void;
  toggleSaveChart: (num: number) => void;
  notes: Record<string, string>;
  setNote: (key: string, text: string) => void;
  savingStatus: 'saved' | 'saving' | 'offline';
  isOnline: boolean;
  offlineQueueCount: number;
  isSpotlightOpen: boolean;
  setIsSpotlightOpen: (open: boolean) => void;
  isIslandExpanded: boolean;
  setIsIslandExpanded: (expanded: boolean) => void;
  references: ReferenceItem[];
  charts: ChartItem[];
  reducedMotion: boolean;
  setReducedMotion: (val: boolean) => void;
  isStandalone: boolean;
  isForeground: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  requestNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
  sendLocalNotification: (title: string, body: string) => Promise<boolean>;
}

const AUTO_LOCK_MS = 5 * 60 * 1000; // 5 minutes
const AppContext = createContext<AppContextType | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentScreen, setCurrentScreen] = useState<ScreenType>('now');
  const [activeEntityId, setActiveEntityId] = useState<string | null>(null);
  const [screenHistory, setScreenHistory] = useState<{ screen: ScreenType; entityId?: string | null }[]>([
    { screen: 'now' }
  ]);

  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('karm_theme_mode');
      return (saved as ThemeMode) || 'signal';
    } catch {
      return 'signal';
    }
  });

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    try {
      localStorage.setItem('karm_theme_mode', mode);
      document.documentElement.setAttribute('data-theme', mode);
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeMode);
    const metaTags = document.querySelectorAll('meta[name="theme-color"]');
    const nextColor =
      themeMode === 'studio' || themeMode === 'day'
        ? '#f2f5fa'
        : themeMode === 'classic'
          ? '#0a0906'
          : '#0c1018';
    metaTags.forEach((tag) => {
      tag.setAttribute('content', nextColor);
    });
  }, [themeMode]);

  const [isStarfishOpen, setIsStarfishOpen] = useState(false);

  const [zohoScanState, setZohoScanState] = useState<'idle' | 'scanning' | 'syncing' | 'completed' | 'error'>('idle');
  const [lastZohoScanTime, setLastZohoScanTime] = useState<string>('Just now');

  const [invoices, setInvoices] = useState<Invoice[]>(INITIAL_INVOICES);
  const [bills] = useState<Bill[]>(INITIAL_BILLS);
  const [bankTransactions, setBankTransactions] = useState<BankTransaction[]>(INITIAL_BANK_TRANSACTIONS);
  const [projects] = useState<Project[]>(INITIAL_PROJECTS);
  const [tasks, setTasks] = useState<Task[]>(INITIAL_TASKS);
  const [files, setFiles] = useState<FileItem[]>(INITIAL_FILES);
  const [vehicles] = useState<Vehicle[]>(INITIAL_VEHICLES);
  const [employees] = useState<Employee[]>(INITIAL_EMPLOYEES);
  const [clients] = useState<ClientAccount[]>(INITIAL_CLIENTS);
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);

  const [savedSelections, setSavedSelections] = useState<{ references: number[]; charts: number[] }>(() => {
    try {
      const stored = localStorage.getItem('karm_selections');
      return stored ? JSON.parse(stored) : { references: [1, 2, 4, 6, 7, 112], charts: [1, 2, 4, 14, 27, 37] };
    } catch {
      return { references: [1, 2, 4, 6, 7, 112], charts: [1, 2, 4, 14, 27, 37] };
    }
  });

  const [notes, setNotes] = useState<Record<string, string>>(() => {
    try {
      const stored = localStorage.getItem('karm_notes');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  const [savingStatus, setSavingStatus] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [offlineQueueCount, setOfflineQueueCount] = useState<number>(0);
  const [isSpotlightOpen, setIsSpotlightOpen] = useState<boolean>(false);
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [isIslandExpanded, setIsIslandExpanded] = useState<boolean>(false);
  const [reducedMotion, setReducedMotionState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const saved = window.localStorage.getItem('karm_reduced_motion');
      if (saved === '1') return true;
      if (saved === '0') return false;
    } catch {
      /* ignore storage restrictions */
    }
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });
  const setReducedMotion = useCallback((val: boolean) => {
    setReducedMotionState(val);
    try {
      window.localStorage.setItem('karm_reduced_motion', val ? '1' : '0');
    } catch {
      /* ignore storage restrictions */
    }
  }, []);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const nav = window.navigator as Navigator & { standalone?: boolean };
    return Boolean(window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true);
  });
  const [isForeground, setIsForeground] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : !document.hidden,
  );
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? window.Notification.permission : 'unsupported',
  );
  const autoLockTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastActivityAtRef = useRef<number>(Date.now());
  const isLockedRef = useRef(isLocked);
  isLockedRef.current = isLocked;

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reducedMotion);
    document.body.classList.toggle('reduce-motion', reducedMotion);
    const osReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    globalGovernor.updateSignals({ prefersReducedMotion: reducedMotion || osReduced });
  }, [reducedMotion]);

  const resetAutoLockTimer = useCallback(() => {
    lastActivityAtRef.current = Date.now();
    if (autoLockTimeoutRef.current) clearTimeout(autoLockTimeoutRef.current);
    autoLockTimeoutRef.current = setTimeout(() => {
      setIsLocked(true);
    }, AUTO_LOCK_MS);
  }, []);

  useEffect(() => {
    const mql = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayChange = () => {
      const nav = window.navigator as Navigator & { standalone?: boolean };
      setIsStandalone(Boolean(mql?.matches || nav.standalone === true));
    };
    mql?.addEventListener?.('change', onDisplayChange);

    const onVisibility = () => {
      const visible = !document.hidden;
      setIsForeground(visible);
      document.body.dataset.bgPaused = visible ? 'false' : 'true';
      if (visible && !isLockedRef.current && Date.now() - lastActivityAtRef.current >= AUTO_LOCK_MS) {
        setIsLocked(true);
      }
    };
    const onPageShow = () => {
      setIsForeground(true);
      document.body.dataset.bgPaused = 'false';
    };
    const onPageHide = () => {
      setIsForeground(false);
      document.body.dataset.bgPaused = 'true';
    };
    const motionMql = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onMotionChange = (ev: MediaQueryListEvent) => {
      try {
        if (window.localStorage.getItem('karm_reduced_motion') === null) {
          setReducedMotionState(ev.matches);
        }
      } catch {
        setReducedMotionState(ev.matches);
      }
    };
    document.body.dataset.bgPaused = document.hidden ? 'true' : 'false';
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('pagehide', onPageHide);
    motionMql?.addEventListener?.('change', onMotionChange);

    return () => {
      mql?.removeEventListener?.('change', onDisplayChange);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('pagehide', onPageHide);
      motionMql?.removeEventListener?.('change', onMotionChange);
    };
  }, []);

  const requestNotificationPermission = useCallback(async (): Promise<NotificationPermission | 'unsupported'> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return 'unsupported';
    }
    try {
      const result = await window.Notification.requestPermission();
      setNotificationPermission(result);
      return result;
    } catch {
      return notificationPermission;
    }
  }, [notificationPermission]);

  const sendLocalNotification = useCallback(async (title: string, body: string): Promise<boolean> => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (window.Notification.permission !== 'granted') return false;
    const brandedTitle = title.includes('ṚTA by KARM') ? title : `ṚTA by KARM · ${title}`;
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(brandedTitle, {
            body,
            icon: '/karm-icon-192.png',
            badge: '/karm-icon-192.png',
          });
          return true;
        }
      }
      new window.Notification(brandedTitle, { body, icon: '/karm-icon-192.png' });
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (isLocked) {
      if (autoLockTimeoutRef.current) clearTimeout(autoLockTimeoutRef.current);
    } else {
      resetAutoLockTimer();
    }
    return () => {
      if (autoLockTimeoutRef.current) clearTimeout(autoLockTimeoutRef.current);
    };
  }, [isLocked, resetAutoLockTimer]);

  useEffect(() => {
    const handleActivity = () => {
      if (!isLocked) resetAutoLockTimer();
    };
    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('click', handleActivity);
    window.addEventListener('touchstart', handleActivity);
    return () => {
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('click', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
    };
  }, [isLocked, resetAutoLockTimer]);

  const noteTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const setNote = useCallback((key: string, text: string) => {
    setNotes(prev => {
      const next = { ...prev, [key]: text };
      setSavingStatus('saving');
      if (noteTimeoutRef.current) clearTimeout(noteTimeoutRef.current);
      noteTimeoutRef.current = setTimeout(() => {
        try {
          localStorage.setItem('karm_notes', JSON.stringify(next));
          setSavingStatus('saved');
        } catch {
          setSavingStatus('offline');
        }
      }, 800);
      return next;
    });
  }, []);

  const selTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toggleSaveReference = useCallback((num: number) => {
    setSavedSelections(prev => {
      const has = prev.references.includes(num);
      const nextRefs = has ? prev.references.filter(n => n !== num) : [...prev.references, num];
      const next = { ...prev, references: nextRefs };
      setSavingStatus('saving');
      if (selTimeoutRef.current) clearTimeout(selTimeoutRef.current);
      selTimeoutRef.current = setTimeout(() => {
        try {
          localStorage.setItem('karm_selections', JSON.stringify(next));
          setSavingStatus('saved');
        } catch {
          setSavingStatus('offline');
        }
      }, 500);
      return next;
    });
  }, []);

  const toggleSaveChart = useCallback((num: number) => {
    setSavedSelections(prev => {
      const has = prev.charts.includes(num);
      const nextCharts = has ? prev.charts.filter(n => n !== num) : [...prev.charts, num];
      const next = { ...prev, charts: nextCharts };
      setSavingStatus('saving');
      if (selTimeoutRef.current) clearTimeout(selTimeoutRef.current);
      selTimeoutRef.current = setTimeout(() => {
        try {
          localStorage.setItem('karm_selections', JSON.stringify(next));
          setSavingStatus('saved');
        } catch {
          setSavingStatus('offline');
        }
      }, 500);
      return next;
    });
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSavingStatus('saved');
      if (offlineQueueCount > 0) {
        setTimeout(() => setOfflineQueueCount(0), 1200);
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSavingStatus('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [offlineQueueCount]);


  const navigateTo = useCallback((screen: ScreenType, entityId: string | null = null) => {
    setCurrentScreen(screen);
    setActiveEntityId(entityId);
    setScreenHistory(prev => [...prev, { screen, entityId }]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const goBack = useCallback(() => {
    if (screenHistory.length > 1) {
      const newHist = [...screenHistory];
      newHist.pop();
      const prev = newHist[newHist.length - 1];
      setScreenHistory(newHist);
      setCurrentScreen(prev.screen);
      setActiveEntityId(prev.entityId || null);
    } else {
      setCurrentScreen('home');
      setActiveEntityId(null);
    }
  }, [screenHistory]);

  const scanTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerZohoLiveScan = useCallback(async () => {
    if (zohoScanState === 'scanning' || zohoScanState === 'syncing') return;
    setZohoScanState('scanning');

    if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);

    try {
      const res = await fetch('/api/v1/news').catch(() => null);
      if (res && res.ok) {
        setZohoScanState('syncing');
      }
    } catch {
      // Practice fallback mode
    }

    scanTimeoutRef.current = setTimeout(() => {
      setZohoScanState('syncing');
      scanTimeoutRef.current = setTimeout(() => {
        setZohoScanState('completed');
        const now = new Date();
        setLastZohoScanTime(`${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`);
        setNotifications(prev => [
          {
            id: 'notif-' + Date.now(),
            title: 'Tesla Coil Scanner: Live Ledger Refresh',
            message: 'Zoho Books live feed scanned. Bank ledger & tax provisions synchronized.',
            category: 'accounting',
            severity: 'success',
            timestamp: 'Just now',
            read: false,
            action_url: '/accounting'
          },
          ...prev
        ]);
        scanTimeoutRef.current = setTimeout(() => setZohoScanState('idle'), 4000);
      }, 1200);
    }, 1500);
  }, [zohoScanState]);

  useEffect(() => {
    return () => {
      if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
    };
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const updateInvoiceStatus = useCallback((id: string, status: Invoice['status']) => {
    setInvoices(prev => prev.map(inv => inv.id === id ? { ...inv, status, balance: status === 'paid' ? '0' : inv.balance } : inv));
  }, []);

  const updateTaskStatus = useCallback((id: string, status: Task['status']) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, status } : t));
  }, []);

  const rebalanceTasksWithAntColony = useCallback(() => {
    setTasks(prev => {
      const copy = [...prev];
      copy.forEach((t, i) => {
        if (t.status === 'in_progress') {
          t.assignee = employees[i % employees.length] ? {
            name: employees[i % employees.length].name,
            avatar: employees[i % employees.length].name.split(' ').map(n => n[0]).join(''),
            role: employees[i % employees.length].role
          } : t.assignee;
        }
      });
      return copy;
    });
  }, [employees]);

  const restoreFileVersionWithJellyfish = useCallback((fileId: string, versionNum: number) => {
    setFiles(prev => prev.map(f => {
      if (f.id === fileId) {
        return {
          ...f,
          updated_at: 'Just now (Restored v' + versionNum + ')',
          versions_count: f.versions_count + 1,
          versions: [
            { version: f.versions_count + 1, date: 'Just now', author: 'Immortal Jellyfish Rollback', note: `Restored back to version ${versionNum}` },
            ...f.versions
          ]
        };
      }
      return f;
    }));
  }, []);

  const reconcileBankTransaction = useCallback((id: string) => {
    setBankTransactions(prev => prev.map(b => b.id === id ? { ...b, status: 'reconciled' } : b));
  }, []);

  const exportToGoogleSheets = useCallback((sheetName: string, data: object[]) => {
    const csvContent = 'data:text/csv;charset=utf-8,' +
      (data.length > 0 ? Object.keys(data[0]).join(',') + '\n' + data.map(row => Object.values(row).join(',')).join('\n') : '');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${sheetName.toLowerCase().replace(/\s+/g, '_')}_export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const syncWithGoogleCalendar = useCallback((taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    const title = encodeURIComponent(`KARM: ${task.title}`);
    const details = encodeURIComponent(`Project: ${task.project_name}\nAssignee: ${task.assignee.name}`);
    const link = document.createElement('a');
    link.href = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [tasks]);

  return (
    <AppContext.Provider
      value={{
        currentScreen,
        activeEntityId,
        navigateTo,
        goBack,
        screenHistory,
        themeMode,
        setThemeMode,
        isLocked,
        setIsLocked,
        isStarfishOpen,
        setIsStarfishOpen,
        zohoScanState,
        lastZohoScanTime,
        triggerZohoLiveScan,
        invoices,
        bills,
        bankTransactions,
        projects,
        tasks,
        files,
        vehicles,
        employees,
        clients,
        notifications,
        clearNotifications,
        updateInvoiceStatus,
        updateTaskStatus,
        rebalanceTasksWithAntColony,
        restoreFileVersionWithJellyfish,
        reconcileBankTransaction,
        exportToGoogleSheets,
        syncWithGoogleCalendar,
        savedSelections,
        toggleSaveReference,
        toggleSaveChart,
        notes,
        setNote,
        savingStatus,
        isOnline,
        offlineQueueCount,
        isSpotlightOpen,
        setIsSpotlightOpen,
        isIslandExpanded,
        setIsIslandExpanded,
        references: REFERENCES,
        charts: CHARTS,
        reducedMotion,
        setReducedMotion,
        isStandalone,
        isForeground,
        notificationPermission,
        requestNotificationPermission,
        sendLocalNotification
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};