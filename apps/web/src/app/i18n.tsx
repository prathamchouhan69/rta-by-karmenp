import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppLocale = 'en-GB' | 'hinglish' | 'hi';

export interface LocaleOption {
  id: AppLocale;
  short: string;
  label: string;
  native: string;
}

export const LOCALE_OPTIONS: readonly LocaleOption[] = [
  { id: 'en-GB', short: 'EN', label: 'English (UK)', native: 'English (UK)' },
  { id: 'hinglish', short: 'Hing', label: 'Hinglish', native: 'Hinglish' },
  { id: 'hi', short: 'हि', label: 'Hindi', native: 'हिन्दी' },
];

const STORAGE_KEY = 'karm_locale_v1';

export type TriText = {
  'en-GB': string;
  hinglish: string;
  hi: string;
};

export function pickText(text: TriText, locale: AppLocale): string {
  return text[locale] || text['en-GB'];
}

export function formatIstDateTime(iso?: string | null): string {
  if (!iso) return 'Not synced yet';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  const d = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date).replace(/\//g, '-');
  const t = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  return `${d} ${t} IST`;
}

export function formatIstDate(iso?: string | null): string {
  if (!iso) return '—';
  const raw = String(iso).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-');
    return `${d}-${m}-${y}`;
  }
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date).replace(/\//g, '-');
}

export const UI_COPY = {
  hubTitle: {
    'en-GB': 'Books Hub — 19 Modules',
    hinglish: 'Books Hub — 19 Modules',
    hi: 'बुक्स हब — 19 मॉड्यूल',
  },
  hubSubtitle: {
    'en-GB': 'Zoho Books India remains the accounting source of truth. Free-plan limits are handled honestly with local workspace parity and explicit approval before every write.',
    hinglish: 'Zoho Books India hi asli accounting source of truth hai. Free plan limits ke liye local workspace parity di gayi hai, aur har write se pehle explicit approval zaroori hai.',
    hi: 'Zoho Books India ही मुख्य लेखा स्रोत है। फ़्री प्लान की सीमाओं के लिए लोकल वर्कस्पेस सुविधाएँ दी गई हैं और हर बदलाव से पहले स्पष्ट स्वीकृति आवश्यक है।',
  },
  explainToggle: {
    'en-GB': 'Explain this to me',
    hinglish: 'Ise samjhao',
    hi: 'इसे सरल भाषा में समझाएँ',
  },
  whatItIs: {
    'en-GB': 'What it is',
    hinglish: 'Yeh kya hai',
    hi: 'यह क्या है',
  },
  whyKarm: {
    'en-GB': 'Why it matters to Karm',
    hinglish: 'Karm ke liye kyon zaroori hai',
    hi: 'Karm के लिए यह क्यों महत्वपूर्ण है',
  },
  rulesLabel: {
    'en-GB': 'Rules & edge cases',
    hinglish: 'Rules aur dhyan rakhne wali baatein',
    hi: 'नियम और सावधानियाँ',
  },
  testsLabel: {
    'en-GB': 'Acceptance tests',
    hinglish: 'Acceptance tests',
    hi: 'स्वीकृति परीक्षण',
  },
  approvalTitle: {
    'en-GB': 'Confirm before saving',
    hinglish: 'Save karne se pehle confirm karein',
    hi: 'सहेजने से पहले पुष्टि करें',
  },
  approvalHint: {
    'en-GB': 'Every write is logged to the immutable audit trail with actor, IST timestamp, screen, and before/after values.',
    hinglish: 'Har write immutable audit trail mein actor, IST time, screen aur before/after values ke saath save hota hai.',
    hi: 'हर बदलाव ऑडिट लॉग में उपयोगकर्ता, IST समय, स्क्रीन और पहले/बाद के मानों के साथ दर्ज होता है।',
  },
  approveBtn: {
    'en-GB': 'Approve & save',
    hinglish: 'Approve aur save karein',
    hi: 'स्वीकृत करें और सहेजें',
  },
  cancelBtn: {
    'en-GB': 'Cancel',
    hinglish: 'Cancel',
    hi: 'रद्द करें',
  },
  sourcePrefix: {
    'en-GB': 'Source',
    hinglish: 'Source',
    hi: 'स्रोत',
  },
  lastSynced: {
    'en-GB': 'Last synced',
    hinglish: 'Last sync',
    hi: 'अंतिम सिंक',
  },
  bankRestrictedTitle: {
    'en-GB': 'Bank balances hidden for this role',
    hinglish: 'Is role ke liye bank balances hidden hain',
    hi: 'इस भूमिका के लिए बैंक बैलेंस छिपे हुए हैं',
  },
  bankRestrictedBody: {
    'en-GB': 'Only Owner, Admin, Accountant, and Finance roles (or users explicitly granted access) can inspect bank and cash balances.',
    hinglish: 'Sirf Owner, Admin, Accountant aur Finance roles (ya jinko permission di gayi hai) bank aur cash balances dekh sakte hain.',
    hi: 'केवल Owner, Admin, Accountant और Finance भूमिकाएँ (या अनुमत उपयोगकर्ता) ही बैंक और नकद शेष देख सकती हैं।',
  },
  checklistTab: {
    'en-GB': 'Checklist & Tests',
    hinglish: 'Checklist aur Tests',
    hi: 'चेकलिस्ट और परीक्षण',
  },
  guideTab: {
    'en-GB': 'How to use it',
    hinglish: 'Kaise use karein',
    hi: 'उपयोग मार्गदर्शिका',
  },
  briefingTab: {
    'en-GB': '08:00 IST Briefing',
    hinglish: '08:00 IST Briefing',
    hi: 'सुबह 08:00 IST ब्रीफिंग',
  },
} as const;

interface I18nContextValue {
  locale: AppLocale;
  setLocale: (next: AppLocale) => void;
  t: (text: TriText) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'en-GB',
  setLocale: () => {},
  t: (text) => text['en-GB'],
});

function readInitialLocale(): AppLocale {
  if (typeof window === 'undefined') return 'en-GB';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en-GB' || saved === 'hinglish' || saved === 'hi') return saved;
  } catch {
    /* ignore storage restrictions */
  }
  return 'en-GB';
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<AppLocale>(readInitialLocale);

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale === 'hi' ? 'hi-IN' : 'en-GB';
    }
  }, [locale]);

  const t = useCallback((text: TriText) => pickText(text, locale), [locale]);

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
