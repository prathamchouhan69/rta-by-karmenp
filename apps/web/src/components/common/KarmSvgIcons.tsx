import React from 'react';

// ==========================================================================
// ṚTA by KARM — PROPRIETARY WEB SVG ICONOGRAPHY (UK ENGLISH)
// Original organic-tech glyph language. No Lucide, Feather, Material,
// FontAwesome, Ionicons, emoji or third-party icon packs are bundled.
// Legacy import specifier 'lucide-react' is resolved here by Vite/TS alias
// so every existing call site renders a first-party KARM SVG.
// ==========================================================================

export interface KarmSvgIconProps extends React.SVGProps<SVGSVGElement> {
  size?: number | string;
  strokeWidth?: number | string;
  absoluteStrokeWidth?: boolean;
  color?: string;
}

export type LucideIcon = React.ComponentType<KarmSvgIconProps>;

interface GlyphSpec {
  paths: string[];
  slash?: boolean;
  mirrorX?: boolean;
  badge?: keyof typeof BADGES;
  plus?: boolean;
}

const BADGES = {
  "!": [
    "M17 15v3",
    "M17 20h.01"
  ],
  "check": [
    "M14.5 17.5l2 2 4-4"
  ],
  "x": [
    "M15 15l4 4",
    "M19 15l-4 4"
  ],
  "minus": [
    "M14.5 17.5h5"
  ],
  "?": [
    "M15 15a2 2 0 1 1 3 1.5c-.7.5-1 .8-1 1.5",
    "M17 20h.01"
  ],
  "up": [
    "M17 19v-5",
    "M15 16l2-2 2 2"
  ],
  "scan": [
    "M14 15h2v2",
    "M18 15h2v2",
    "M14 19h2",
    "M18 19h2"
  ],
  "table": [
    "M14 15h6",
    "M14 18h6",
    "M17 15v5"
  ],
  "plus": [
    "M17 15v5",
    "M14.5 17.5h5"
  ],
  "search": [
    "M16 16l4 4"
  ],
  "clock": [
    "M17 15.2v2.3l1.6 1"
  ]
} as const;

const GLYPHS = {
  "activity": [
    "M2 12h4l2.5-6 3.5 12 3-8 2 2h5"
  ],
  "alert": [
    "M12 3 21 19H3L12 3Z",
    "M12 9v5",
    "M12 17h.01"
  ],
  "arrowDown": [
    "M12 4v15",
    "M7 14l5 5 5-5"
  ],
  "arrowLeft": [
    "M20 12H5",
    "M10 7l-5 5 5 5"
  ],
  "arrowRight": [
    "M4 12h15",
    "M14 7l5 5-5 5"
  ],
  "arrowUp": [
    "M12 20V5",
    "M7 10l5-5 5 5"
  ],
  "award": [
    "M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z",
    "M9 14l-1 7 4-2 4 2-1-7"
  ],
  "ban": [
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
    "M6 6l12 12"
  ],
  "banknote": [
    "M3 6h18v12H3z",
    "M7 12h.01",
    "M17 12h.01",
    "M10 12a2 2 0 0 1 4 0 2 2 0 0 0 4 0"
  ],
  "bars": [
    "M4 20v-6",
    "M10 20V6",
    "M16 20v-9",
    "M22 20V3"
  ],
  "bell": [
    "M6 17V10a6 6 0 0 1 12 0v7l2 2H4l2-2Z",
    "M10 21h4"
  ],
  "book": [
    "M4 5c3-1 5-1 8 1 3-2 5-2 8-1v14c-3-1-5-1-8 1-3-2-5-2-8-1V5Z",
    "M12 6v14"
  ],
  "bookmark": [
    "M6 3h12v18l-6-4-6 4V3Z"
  ],
  "bot": [
    "M6 8h12v10H6z",
    "M12 4v4",
    "M9 13h.01",
    "M15 13h.01",
    "M9 18v3",
    "M15 18v3"
  ],
  "boxes": [
    "M12 3 4 7v8l8 4 8-4V7l-8-4Z",
    "M4 7l8 4 8-4",
    "M12 11v8"
  ],
  "brain": [
    "M12 5a3 3 0 0 0-5.5-1.5A3.5 3.5 0 0 0 4 9a4 4 0 0 0 1 7 3 3 0 0 0 7 1V5Z",
    "M12 5a3 3 0 0 1 5.5-1.5A3.5 3.5 0 0 1 20 9a4 4 0 0 1-1 7 3 3 0 0 1-7 1V5Z"
  ],
  "briefcase": [
    "M3 8h18v12H3z",
    "M9 8V5h6v3",
    "M3 13h18"
  ],
  "building": [
    "M4 21V5l8-2 8 2v16",
    "M8 9h2",
    "M14 9h2",
    "M8 13h2",
    "M14 13h2",
    "M10 21v-4h4v4"
  ],
  "calculator": [
    "M5 3h14v18H5z",
    "M8 7h8",
    "M8 11h2",
    "M14 11h2",
    "M8 15h2",
    "M14 15h2",
    "M8 18h8"
  ],
  "calendar": [
    "M4 6h16v15H4z",
    "M8 3v4",
    "M16 3v4",
    "M4 11h16",
    "M8 15h3"
  ],
  "camera": [
    "M4 8h3l2-3h6l2 3h3v12H4V8Z",
    "M12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"
  ],
  "check": [
    "M4 12l5 5L20 6"
  ],
  "chevronDown": [
    "M6 9l6 6 6-6"
  ],
  "chevronLeft": [
    "M15 6l-6 6 6 6"
  ],
  "chevronRight": [
    "M9 6l6 6-6 6"
  ],
  "chevronUp": [
    "M6 15l6-6 6 6"
  ],
  "circle": [
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
  ],
  "clipboard": [
    "M8 4H6v17h12V4h-2",
    "M9 3h6v3H9z",
    "M9 12h6",
    "M9 16h4"
  ],
  "clock": [
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
    "M12 7v5l3.5 2"
  ],
  "cloud": [
    "M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 11a3.5 3.5 0 0 1 .5 7H7Z"
  ],
  "command": [
    "M8 8V6a2 2 0 1 0-2 2h12a2 2 0 1 0-2-2v12a2 2 0 1 0 2-2H6a2 2 0 1 0 2 2V8Z"
  ],
  "compass": [
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
    "M15 9l-2 4-4 2 2-4 4-2Z"
  ],
  "copy": [
    "M8 8h12v12H8z",
    "M4 16H3V4h12v1"
  ],
  "cpu": [
    "M7 7h10v10H7z",
    "M10 10h4v4h-4z",
    "M9 3v4",
    "M15 3v4",
    "M9 17v4",
    "M15 17v4",
    "M3 9h4",
    "M3 15h4",
    "M17 9h4",
    "M17 15h4"
  ],
  "database": [
    "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z",
    "M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6",
    "M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"
  ],
  "download": [
    "M12 3v12",
    "M7 11l5 5 5-5",
    "M4 20h16"
  ],
  "edit": [
    "M4 20h4l11-11-4-4L4 16v4Z",
    "M14 5l4 4"
  ],
  "eraser": [
    "M4 16l9-9 5 5-7 7H6l-2-3Z",
    "M10 20h10"
  ],
  "external": [
    "M14 4h6v6",
    "M20 4l-9 9",
    "M18 14v6H4V6h6"
  ],
  "eye": [
    "M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z",
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"
  ],
  "factory": [
    "M3 21V9l6 4V9l6 4V5h6v16H3Z",
    "M7 17h2",
    "M13 17h2"
  ],
  "feather": [
    "M20 4c-6 0-11 3-13 8-1 3-1 5-3 8 4-1 7-2 9-5 4-5 7-8 7-11Z",
    "M4 20l9-9"
  ],
  "file": [
    "M6 3h8l4 4v14H6V3Z",
    "M14 3v4h4",
    "M9 12h6",
    "M9 16h4"
  ],
  "files": [
    "M7 3h9l4 4v10h-4",
    "M4 7h9l4 4v10H4V7Z"
  ],
  "filter": [
    "M3 5h18l-7 8v6l-4 2v-8L3 5Z"
  ],
  "flame": [
    "M12 3c3 4 6 6 6 10a6 6 0 0 1-12 0c0-2 1-4 3-6 0 2 1 3 2 3 0-3 0-5 1-7Z"
  ],
  "flask": [
    "M9 3h6",
    "M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6A2 2 0 0 0 19 18l-5-9V3",
    "M7.5 15h9"
  ],
  "folder": [
    "M3 6h7l2 2h9v12H3V6Z"
  ],
  "fuel": [
    "M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16",
    "M3 21h13",
    "M7 8h6",
    "M15 9l3 2v7a2 2 0 0 0 4 0v-5l-2-3"
  ],
  "gauge": [
    "M12 4a9 9 0 1 0 9 9",
    "M12 13l4-4",
    "M5 19h14"
  ],
  "globe": [
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
    "M3 12h18",
    "M12 3c3 3 3 15 0 18-3-3-3-15 0-18Z"
  ],
  "grip": [
    "M4 9h16",
    "M4 15h16"
  ],
  "handshake": [
    "M3 11l4-3 4 2 3-2 7 4-3 5-4-2-3 2-3-2-5 1V11Z"
  ],
  "harddrive": [
    "M3 6h18v12H3z",
    "M6 14h.01",
    "M10 14h.01"
  ],
  "hardhat": [
    "M4 15a8 8 0 0 1 16 0",
    "M2 15h20v4H2z",
    "M11 7V5h2v2"
  ],
  "hash": [
    "M9 3L7 21",
    "M17 3l-2 18",
    "M4 9h16",
    "M3 15h16"
  ],
  "history": [
    "M4 12a8 8 0 1 0 2.5-5.8",
    "M4 4v4h4",
    "M12 8v4l3 2"
  ],
  "key": [
    "M15 3a5 5 0 1 0-3.5 8.6L4 19v2h3l1-2h2v-2h2l2-2a5 5 0 0 0 1-12Z"
  ],
  "landmark": [
    "M3 10 12 4l9 6",
    "M5 10v9",
    "M10 10v9",
    "M14 10v9",
    "M19 10v9",
    "M3 21h18"
  ],
  "language": [
    "M4 5h10",
    "M9 3v2",
    "M12 5c-1 5-4 9-8 12",
    "M7 10c2 3 5 6 9 8",
    "M14 14l3 7 3-7",
    "M15 17h4"
  ],
  "layers": [
    "M12 3 3 8l9 5 9-5-9-5Z",
    "M3 12l9 5 9-5",
    "M3 16l9 5 9-5"
  ],
  "layout": [
    "M3 4h18v16H3z",
    "M3 9h18",
    "M9 9v11"
  ],
  "leaf": [
    "M20 4C10 4 4 9 4 16a4 4 0 0 0 4 4c7 0 12-6 12-16Z",
    "M5 19c3-5 7-8 12-11"
  ],
  "lightbulb": [
    "M9 18h6",
    "M10 21h4",
    "M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z"
  ],
  "list": [
    "M8 6h13",
    "M8 12h13",
    "M8 18h13",
    "M3 6h.01",
    "M3 12h.01",
    "M3 18h.01"
  ],
  "loader": [
    "M12 3v3",
    "M12 18v3",
    "M3 12h3",
    "M18 12h3",
    "M5.6 5.6l2.1 2.1",
    "M16.3 16.3l2.1 2.1",
    "M18.4 5.6l-2.1 2.1",
    "M7.7 16.3l-2.1 2.1"
  ],
  "lock": [
    "M6 11h12v10H6z",
    "M9 11V7a3 3 0 0 1 6 0v4",
    "M12 15v3"
  ],
  "login": [
    "M10 4H5v16h5",
    "M14 8l4 4-4 4",
    "M18 12H9"
  ],
  "logout": [
    "M14 4h5v16h-5",
    "M10 8l-4 4 4 4",
    "M6 12h9"
  ],
  "mail": [
    "M3 6h18v12H3z",
    "M3 7l9 6 9-6"
  ],
  "map": [
    "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6Z",
    "M9 4v14",
    "M15 6v14"
  ],
  "mapPin": [
    "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z",
    "M12 8a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"
  ],
  "menu": [
    "M4 7h16",
    "M4 12h16",
    "M4 17h16"
  ],
  "message": [
    "M4 5h16v11H9l-5 4V5Z",
    "M8 9h8",
    "M8 12h5"
  ],
  "mic": [
    "M9 4a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0V4Z",
    "M6 11a6 6 0 0 0 12 0",
    "M12 17v4",
    "M9 21h6"
  ],
  "minus": [
    "M5 12h14"
  ],
  "moon": [
    "M19 15A8 8 0 0 1 9 5 8 8 0 1 0 19 15Z"
  ],
  "more": [
    "M5 12h.01",
    "M12 12h.01",
    "M19 12h.01"
  ],
  "nav": [
    "M12 3 20 20l-8-4-8 4 8-17Z"
  ],
  "orbit": [
    "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z",
    "M4 12a8 4 0 1 0 16 0 8 4 0 1 0-16 0Z"
  ],
  "package": [
    "M12 3 4 7v10l8 4 8-4V7l-8-4Z",
    "M4 7l8 4 8-4",
    "M8 5l8 4"
  ],
  "palette": [
    "M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 1.5-3.3 2 2 0 0 1 1.5-3.2H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3Z",
    "M7 11h.01",
    "M10 7h.01",
    "M15 7h.01"
  ],
  "panel": [
    "M3 4h18v16H3z",
    "M9 4v16"
  ],
  "paperclip": [
    "M9 13l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l8-8"
  ],
  "pause": [
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
    "M9 9v6",
    "M15 9v6"
  ],
  "pencil": [
    "M4 20l4-1L19 8l-3-3L5 16l-1 4Z",
    "M14 7l3 3"
  ],
  "phone": [
    "M6 4h4l2 5-3 2a11 11 0 0 0 4 4l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2Z"
  ],
  "pin": [
    "M12 21v-7",
    "M8 4h8l-1 6 3 3H6l3-3-1-6Z"
  ],
  "play": [
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
    "M10 8l6 4-6 4V8Z"
  ],
  "plus": [
    "M12 5v14",
    "M5 12h14"
  ],
  "printer": [
    "M7 8V3h10v5",
    "M4 8h16v9h-3v4H7v-4H4V8Z",
    "M8 14h8"
  ],
  "quote": [
    "M5 11V7a3 3 0 0 1 3-3h3v7H8c0 2 1 3 3 3v3c-3 0-6-2-6-6Z",
    "M15 11V7a3 3 0 0 1 3-3h1v7h-3c0 2 1 3 3 3v3c-3 0-5-2-5-6Z"
  ],
  "receipt": [
    "M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z",
    "M9 8h6",
    "M9 12h6"
  ],
  "refresh": [
    "M20 7v5h-5",
    "M4 17v-5h5",
    "M5.5 9A7 7 0 0 1 18 7l2 5",
    "M18.5 15A7 7 0 0 1 6 17l-2-5"
  ],
  "rotate": [
    "M4 12a8 8 0 1 1 3 6.2",
    "M4 5v7h7"
  ],
  "route": [
    "M6 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z",
    "M18 15a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z",
    "M6 9v4a4 4 0 0 0 4 4h8"
  ],
  "ruler": [
    "M3 15 15 3l6 6L9 21l-6-6Z",
    "M7 11l2 2",
    "M11 7l2 2"
  ],
  "save": [
    "M4 4h13l3 3v13H4V4Z",
    "M8 4v5h8V4",
    "M8 20v-6h8v6"
  ],
  "scale": [
    "M12 4v16",
    "M5 8h14",
    "M5 8 2 15h6L5 8Z",
    "M19 8l-3 7h6l-3-7Z",
    "M8 20h8"
  ],
  "search": [
    "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z",
    "M16 16l5 5"
  ],
  "send": [
    "M3 11 21 4l-6 17-4-7-8-3Z",
    "M11 14 21 4"
  ],
  "server": [
    "M4 4h16v7H4z",
    "M4 13h16v7H4z",
    "M8 7h.01",
    "M8 16h.01"
  ],
  "settings": [
    "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
    "M12 2v3",
    "M12 19v3",
    "M2 12h3",
    "M19 12h3",
    "M5 5l2 2",
    "M17 17l2 2",
    "M19 5l-2 2",
    "M7 17l-2 2"
  ],
  "share": [
    "M12 3v12",
    "M8 7l4-4 4 4",
    "M5 13v8h14v-8"
  ],
  "shield": [
    "M12 3 20 6v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Z"
  ],
  "signal": [
    "M4 19v-3",
    "M9 19v-7",
    "M14 19V8",
    "M19 19V4"
  ],
  "siren": [
    "M7 18V10a5 5 0 0 1 10 0v8H7Z",
    "M4 18h16",
    "M12 3v2",
    "M5 7l1.5 1.5",
    "M19 7l-1.5 1.5"
  ],
  "sliders": [
    "M4 7h16",
    "M4 12h16",
    "M4 17h16",
    "M9 5v4",
    "M15 10v4",
    "M8 15v4"
  ],
  "smartphone": [
    "M7 2h10v20H7z",
    "M11 19h2"
  ],
  "sparkles": [
    "M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z",
    "M19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z"
  ],
  "square": [
    "M4 4h16v16H4z"
  ],
  "star": [
    "M12 3l2.7 5.8 6.3.9-4.5 4.5 1 6.3L12 17.5 6.5 20.5l1-6.3L3 9.7l6.3-.9L12 3Z"
  ],
  "stethoscope": [
    "M6 3v6a4 4 0 0 0 8 0V3",
    "M10 13v2a4 4 0 0 0 8 0v-2",
    "M18 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"
  ],
  "sticky": [
    "M4 4h16v11l-5 5H4V4Z",
    "M15 20v-5h5"
  ],
  "table": [
    "M3 4h18v16H3z",
    "M3 9h18",
    "M3 14h18",
    "M10 4v16",
    "M16 4v16"
  ],
  "target": [
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
    "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z",
    "M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z"
  ],
  "terminal": [
    "M4 4h16v16H4z",
    "M8 9l3 3-3 3",
    "M13 15h4"
  ],
  "trash": [
    "M4 7h16",
    "M9 7V4h6v3",
    "M6 7l1 14h10l1-14",
    "M10 11v7",
    "M14 11v7"
  ],
  "trending": [
    "M3 17 9 11l4 4 8-8",
    "M15 7h6v6"
  ],
  "trophy": [
    "M7 4h10v6a5 5 0 0 1-10 0V4Z",
    "M7 6H4v2a3 3 0 0 0 3 3",
    "M17 6h3v2a3 3 0 0 1-3 3",
    "M12 15v4",
    "M8 20h8"
  ],
  "truck": [
    "M3 6h11v11H3z",
    "M14 9h4l3 3v5h-7",
    "M7 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
    "M18 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"
  ],
  "type": [
    "M4 6V4h16v2",
    "M12 4v16",
    "M9 20h6"
  ],
  "unlock": [
    "M6 11h12v10H6z",
    "M9 11V7a3 3 0 0 1 6 0",
    "M12 15v3"
  ],
  "unplug": [
    "M9 3v5",
    "M15 3v5",
    "M6 8h12v3a6 6 0 0 1-12 0V8Z",
    "M12 17v4"
  ],
  "upload": [
    "M12 16V4",
    "M7 9l5-5 5 5",
    "M4 20h16"
  ],
  "user": [
    "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
    "M5 21c0-4 3-6 7-6s7 2 7 6"
  ],
  "users": [
    "M9 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z",
    "M3 20c0-3.3 2.7-5 6-5s6 1.7 6 5",
    "M16 5a3 3 0 0 1 0 6",
    "M17 15c2.3.4 4 2 4 5"
  ],
  "volume": [
    "M4 9h4l5-4v14l-5-4H4V9Z",
    "M17 8a5 5 0 0 1 0 8",
    "M19 5a9 9 0 0 1 0 14"
  ],
  "wallet": [
    "M4 7h15v13H4z",
    "M4 7V5h12",
    "M15 13h5v4h-5a2 2 0 0 1 0-4Z"
  ],
  "wand": [
    "M4 20 18 6",
    "M15 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z",
    "M5 4v3",
    "M4 5.5h3"
  ],
  "waves": [
    "M3 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0",
    "M3 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0",
    "M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0"
  ],
  "wifi": [
    "M3 9a13 13 0 0 1 18 0",
    "M6 12.5a8.5 8.5 0 0 1 12 0",
    "M9.5 16a3.5 3.5 0 0 1 5 0",
    "M12 19h.01"
  ],
  "wrench": [
    "M20 5a5 5 0 0 1-6.5 6.5L6 19l-2-2 7.5-7.5A5 5 0 0 1 17 3l-3 3 2 2 3-3a5 5 0 0 1 1 0Z"
  ],
  "x": [
    "M6 6l12 12",
    "M18 6 6 18"
  ],
  "zap": [
    "M13 3 5 14h6l-1 7 9-11h-6l0-7Z"
  ],
  "zoom": [
    "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z",
    "M16 16l5 5",
    "M8 11h6",
    "M11 8v6"
  ]
} as const;

const ICON_SPECS: Record<string, GlyphSpec> = {
  "Activity": {
    "paths": [
      "M2 12h4l2.5-6 3.5 12 3-8 2 2h5"
    ]
  },
  "AlertCircle": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
    ],
    "badge": "!"
  },
  "AlertTriangle": {
    "paths": [
      "M12 3 21 19H3L12 3Z",
      "M12 9v5",
      "M12 17h.01"
    ]
  },
  "ArrowDown": {
    "paths": [
      "M12 4v15",
      "M7 14l5 5 5-5"
    ]
  },
  "ArrowDownLeft": {
    "paths": [
      "M12 4v15",
      "M7 14l5 5 5-5"
    ],
    "mirrorX": true
  },
  "ArrowDownRight": {
    "paths": [
      "M12 4v15",
      "M7 14l5 5 5-5"
    ]
  },
  "ArrowLeft": {
    "paths": [
      "M20 12H5",
      "M10 7l-5 5 5 5"
    ]
  },
  "ArrowRight": {
    "paths": [
      "M4 12h15",
      "M14 7l5 5-5 5"
    ]
  },
  "ArrowRightLeft": {
    "paths": [
      "M20 7v5h-5",
      "M4 17v-5h5",
      "M5.5 9A7 7 0 0 1 18 7l2 5",
      "M18.5 15A7 7 0 0 1 6 17l-2-5"
    ]
  },
  "ArrowUp": {
    "paths": [
      "M12 20V5",
      "M7 10l5-5 5 5"
    ]
  },
  "ArrowUpRight": {
    "paths": [
      "M12 20V5",
      "M7 10l5-5 5 5"
    ]
  },
  "Award": {
    "paths": [
      "M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z",
      "M9 14l-1 7 4-2 4 2-1-7"
    ]
  },
  "Ban": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
      "M6 6l12 12"
    ]
  },
  "Banknote": {
    "paths": [
      "M3 6h18v12H3z",
      "M7 12h.01",
      "M17 12h.01",
      "M10 12a2 2 0 0 1 4 0 2 2 0 0 0 4 0"
    ]
  },
  "BarChart3": {
    "paths": [
      "M4 20v-6",
      "M10 20V6",
      "M16 20v-9",
      "M22 20V3"
    ]
  },
  "Bell": {
    "paths": [
      "M6 17V10a6 6 0 0 1 12 0v7l2 2H4l2-2Z",
      "M10 21h4"
    ]
  },
  "BellPlus": {
    "paths": [
      "M6 17V10a6 6 0 0 1 12 0v7l2 2H4l2-2Z",
      "M10 21h4"
    ],
    "plus": true
  },
  "BookOpen": {
    "paths": [
      "M4 5c3-1 5-1 8 1 3-2 5-2 8-1v14c-3-1-5-1-8 1-3-2-5-2-8-1V5Z",
      "M12 6v14"
    ]
  },
  "Bookmark": {
    "paths": [
      "M6 3h12v18l-6-4-6 4V3Z"
    ]
  },
  "BookmarkPlus": {
    "paths": [
      "M6 3h12v18l-6-4-6 4V3Z"
    ],
    "plus": true
  },
  "Bot": {
    "paths": [
      "M6 8h12v10H6z",
      "M12 4v4",
      "M9 13h.01",
      "M15 13h.01",
      "M9 18v3",
      "M15 18v3"
    ]
  },
  "Boxes": {
    "paths": [
      "M12 3 4 7v8l8 4 8-4V7l-8-4Z",
      "M4 7l8 4 8-4",
      "M12 11v8"
    ]
  },
  "Brain": {
    "paths": [
      "M12 5a3 3 0 0 0-5.5-1.5A3.5 3.5 0 0 0 4 9a4 4 0 0 0 1 7 3 3 0 0 0 7 1V5Z",
      "M12 5a3 3 0 0 1 5.5-1.5A3.5 3.5 0 0 1 20 9a4 4 0 0 1-1 7 3 3 0 0 1-7 1V5Z"
    ]
  },
  "BrainCircuit": {
    "paths": [
      "M12 5a3 3 0 0 0-5.5-1.5A3.5 3.5 0 0 0 4 9a4 4 0 0 0 1 7 3 3 0 0 0 7 1V5Z",
      "M12 5a3 3 0 0 1 5.5-1.5A3.5 3.5 0 0 1 20 9a4 4 0 0 1-1 7 3 3 0 0 1-7 1V5Z"
    ],
    "plus": true
  },
  "BriefcaseBusiness": {
    "paths": [
      "M3 8h18v12H3z",
      "M9 8V5h6v3",
      "M3 13h18"
    ]
  },
  "Building2": {
    "paths": [
      "M4 21V5l8-2 8 2v16",
      "M8 9h2",
      "M14 9h2",
      "M8 13h2",
      "M14 13h2",
      "M10 21v-4h4v4"
    ]
  },
  "Calculator": {
    "paths": [
      "M5 3h14v18H5z",
      "M8 7h8",
      "M8 11h2",
      "M14 11h2",
      "M8 15h2",
      "M14 15h2",
      "M8 18h8"
    ]
  },
  "Calendar": {
    "paths": [
      "M4 6h16v15H4z",
      "M8 3v4",
      "M16 3v4",
      "M4 11h16",
      "M8 15h3"
    ]
  },
  "CalendarClock": {
    "paths": [
      "M4 6h16v15H4z",
      "M8 3v4",
      "M16 3v4",
      "M4 11h16",
      "M8 15h3"
    ],
    "badge": "clock"
  },
  "CalendarDays": {
    "paths": [
      "M4 6h16v15H4z",
      "M8 3v4",
      "M16 3v4",
      "M4 11h16",
      "M8 15h3"
    ]
  },
  "CalendarPlus": {
    "paths": [
      "M4 6h16v15H4z",
      "M8 3v4",
      "M16 3v4",
      "M4 11h16",
      "M8 15h3"
    ],
    "plus": true
  },
  "Camera": {
    "paths": [
      "M4 8h3l2-3h6l2 3h3v12H4V8Z",
      "M12 10a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z"
    ]
  },
  "Check": {
    "paths": [
      "M4 12l5 5L20 6"
    ]
  },
  "CheckCheck": {
    "paths": [
      "M4 12l5 5L20 6"
    ],
    "plus": true
  },
  "CheckCircle2": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
    ],
    "badge": "check"
  },
  "CheckSquare": {
    "paths": [
      "M4 4h16v16H4z"
    ],
    "badge": "check"
  },
  "ChevronDown": {
    "paths": [
      "M6 9l6 6 6-6"
    ]
  },
  "ChevronLeft": {
    "paths": [
      "M15 6l-6 6 6 6"
    ]
  },
  "ChevronRight": {
    "paths": [
      "M9 6l6 6-6 6"
    ]
  },
  "ChevronUp": {
    "paths": [
      "M6 15l6-6 6 6"
    ]
  },
  "Circle": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
    ]
  },
  "CircleAlert": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
    ],
    "badge": "!"
  },
  "CircleGauge": {
    "paths": [
      "M12 4a9 9 0 1 0 9 9",
      "M12 13l4-4",
      "M5 19h14"
    ]
  },
  "CircleHelp": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
    ],
    "badge": "?"
  },
  "ClipboardCheck": {
    "paths": [
      "M8 4H6v17h12V4h-2",
      "M9 3h6v3H9z",
      "M9 12h6",
      "M9 16h4"
    ],
    "badge": "check"
  },
  "ClipboardCopy": {
    "paths": [
      "M8 4H6v17h12V4h-2",
      "M9 3h6v3H9z",
      "M9 12h6",
      "M9 16h4"
    ],
    "plus": true
  },
  "ClipboardList": {
    "paths": [
      "M8 4H6v17h12V4h-2",
      "M9 3h6v3H9z",
      "M9 12h6",
      "M9 16h4"
    ]
  },
  "Clock": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
      "M12 7v5l3.5 2"
    ]
  },
  "Clock3": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
      "M12 7v5l3.5 2"
    ]
  },
  "Cloud": {
    "paths": [
      "M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 11a3.5 3.5 0 0 1 .5 7H7Z"
    ]
  },
  "CloudOff": {
    "paths": [
      "M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 11a3.5 3.5 0 0 1 .5 7H7Z"
    ],
    "slash": true
  },
  "CloudUpload": {
    "paths": [
      "M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 11a3.5 3.5 0 0 1 .5 7H7Z"
    ],
    "badge": "up"
  },
  "Command": {
    "paths": [
      "M8 8V6a2 2 0 1 0-2 2h12a2 2 0 1 0-2-2v12a2 2 0 1 0 2-2H6a2 2 0 1 0 2 2V8Z"
    ]
  },
  "Compass": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
      "M15 9l-2 4-4 2 2-4 4-2Z"
    ]
  },
  "Copy": {
    "paths": [
      "M8 8h12v12H8z",
      "M4 16H3V4h12v1"
    ]
  },
  "Cpu": {
    "paths": [
      "M7 7h10v10H7z",
      "M10 10h4v4h-4z",
      "M9 3v4",
      "M15 3v4",
      "M9 17v4",
      "M15 17v4",
      "M3 9h4",
      "M3 15h4",
      "M17 9h4",
      "M17 15h4"
    ]
  },
  "Database": {
    "paths": [
      "M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3Z",
      "M4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6",
      "M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"
    ]
  },
  "Download": {
    "paths": [
      "M12 3v12",
      "M7 11l5 5 5-5",
      "M4 20h16"
    ]
  },
  "Edit3": {
    "paths": [
      "M4 20h4l11-11-4-4L4 16v4Z",
      "M14 5l4 4"
    ]
  },
  "Eraser": {
    "paths": [
      "M4 16l9-9 5 5-7 7H6l-2-3Z",
      "M10 20h10"
    ]
  },
  "ExternalLink": {
    "paths": [
      "M14 4h6v6",
      "M20 4l-9 9",
      "M18 14v6H4V6h6"
    ]
  },
  "Eye": {
    "paths": [
      "M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z",
      "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"
    ]
  },
  "EyeOff": {
    "paths": [
      "M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z",
      "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"
    ],
    "slash": true
  },
  "Factory": {
    "paths": [
      "M3 21V9l6 4V9l6 4V5h6v16H3Z",
      "M7 17h2",
      "M13 17h2"
    ]
  },
  "Feather": {
    "paths": [
      "M20 4c-6 0-11 3-13 8-1 3-1 5-3 8 4-1 7-2 9-5 4-5 7-8 7-11Z",
      "M4 20l9-9"
    ]
  },
  "FileArchive": {
    "paths": [
      "M6 3h8l4 4v14H6V3Z",
      "M14 3v4h4",
      "M9 12h6",
      "M9 16h4"
    ],
    "badge": "plus"
  },
  "FileCheck2": {
    "paths": [
      "M6 3h8l4 4v14H6V3Z",
      "M14 3v4h4",
      "M9 12h6",
      "M9 16h4"
    ],
    "badge": "check"
  },
  "FilePlus2": {
    "paths": [
      "M6 3h8l4 4v14H6V3Z",
      "M14 3v4h4",
      "M9 12h6",
      "M9 16h4"
    ],
    "plus": true
  },
  "FileScan": {
    "paths": [
      "M6 3h8l4 4v14H6V3Z",
      "M14 3v4h4",
      "M9 12h6",
      "M9 16h4"
    ],
    "badge": "scan"
  },
  "FileSpreadsheet": {
    "paths": [
      "M6 3h8l4 4v14H6V3Z",
      "M14 3v4h4",
      "M9 12h6",
      "M9 16h4"
    ],
    "badge": "table"
  },
  "FileText": {
    "paths": [
      "M6 3h8l4 4v14H6V3Z",
      "M14 3v4h4",
      "M9 12h6",
      "M9 16h4"
    ]
  },
  "Files": {
    "paths": [
      "M7 3h9l4 4v10h-4",
      "M4 7h9l4 4v10H4V7Z"
    ]
  },
  "Flame": {
    "paths": [
      "M12 3c3 4 6 6 6 10a6 6 0 0 1-12 0c0-2 1-4 3-6 0 2 1 3 2 3 0-3 0-5 1-7Z"
    ]
  },
  "FlaskConical": {
    "paths": [
      "M9 3h6",
      "M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6A2 2 0 0 0 19 18l-5-9V3",
      "M7.5 15h9"
    ]
  },
  "FolderOpen": {
    "paths": [
      "M3 6h7l2 2h9v12H3V6Z"
    ]
  },
  "FormInput": {
    "paths": [
      "M3 4h18v16H3z",
      "M3 9h18",
      "M3 14h18",
      "M10 4v16",
      "M16 4v16"
    ]
  },
  "Fuel": {
    "paths": [
      "M4 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16",
      "M3 21h13",
      "M7 8h6",
      "M15 9l3 2v7a2 2 0 0 0 4 0v-5l-2-3"
    ]
  },
  "Gauge": {
    "paths": [
      "M12 4a9 9 0 1 0 9 9",
      "M12 13l4-4",
      "M5 19h14"
    ]
  },
  "Globe": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
      "M3 12h18",
      "M12 3c3 3 3 15 0 18-3-3-3-15 0-18Z"
    ]
  },
  "Globe2": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
      "M3 12h18",
      "M12 3c3 3 3 15 0 18-3-3-3-15 0-18Z"
    ]
  },
  "GripHorizontal": {
    "paths": [
      "M4 9h16",
      "M4 15h16"
    ]
  },
  "Handshake": {
    "paths": [
      "M3 11l4-3 4 2 3-2 7 4-3 5-4-2-3 2-3-2-5 1V11Z"
    ]
  },
  "HardDrive": {
    "paths": [
      "M3 6h18v12H3z",
      "M6 14h.01",
      "M10 14h.01"
    ]
  },
  "HardHat": {
    "paths": [
      "M4 15a8 8 0 0 1 16 0",
      "M2 15h20v4H2z",
      "M11 7V5h2v2"
    ]
  },
  "Hash": {
    "paths": [
      "M9 3L7 21",
      "M17 3l-2 18",
      "M4 9h16",
      "M3 15h16"
    ]
  },
  "HelpCircle": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
    ],
    "badge": "?"
  },
  "History": {
    "paths": [
      "M4 12a8 8 0 1 0 2.5-5.8",
      "M4 4v4h4",
      "M12 8v4l3 2"
    ]
  },
  "ImageOff": {
    "paths": [
      "M4 4h16v16H4z"
    ],
    "slash": true
  },
  "KeyRound": {
    "paths": [
      "M15 3a5 5 0 1 0-3.5 8.6L4 19v2h3l1-2h2v-2h2l2-2a5 5 0 0 0 1-12Z"
    ]
  },
  "Landmark": {
    "paths": [
      "M3 10 12 4l9 6",
      "M5 10v9",
      "M10 10v9",
      "M14 10v9",
      "M19 10v9",
      "M3 21h18"
    ]
  },
  "Languages": {
    "paths": [
      "M4 5h10",
      "M9 3v2",
      "M12 5c-1 5-4 9-8 12",
      "M7 10c2 3 5 6 9 8",
      "M14 14l3 7 3-7",
      "M15 17h4"
    ]
  },
  "Layers": {
    "paths": [
      "M12 3 3 8l9 5 9-5-9-5Z",
      "M3 12l9 5 9-5",
      "M3 16l9 5 9-5"
    ]
  },
  "LayoutDashboard": {
    "paths": [
      "M3 4h18v16H3z",
      "M3 9h18",
      "M9 9v11"
    ]
  },
  "LayoutGrid": {
    "paths": [
      "M3 4h18v16H3z",
      "M3 9h18",
      "M9 9v11"
    ]
  },
  "Leaf": {
    "paths": [
      "M20 4C10 4 4 9 4 16a4 4 0 0 0 4 4c7 0 12-6 12-16Z",
      "M5 19c3-5 7-8 12-11"
    ]
  },
  "Lightbulb": {
    "paths": [
      "M9 18h6",
      "M10 21h4",
      "M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z"
    ]
  },
  "ListChecks": {
    "paths": [
      "M8 6h13",
      "M8 12h13",
      "M8 18h13",
      "M3 6h.01",
      "M3 12h.01",
      "M3 18h.01"
    ]
  },
  "Loader2": {
    "paths": [
      "M12 3v3",
      "M12 18v3",
      "M3 12h3",
      "M18 12h3",
      "M5.6 5.6l2.1 2.1",
      "M16.3 16.3l2.1 2.1",
      "M18.4 5.6l-2.1 2.1",
      "M7.7 16.3l-2.1 2.1"
    ]
  },
  "Lock": {
    "paths": [
      "M6 11h12v10H6z",
      "M9 11V7a3 3 0 0 1 6 0v4",
      "M12 15v3"
    ]
  },
  "LockKeyhole": {
    "paths": [
      "M6 11h12v10H6z",
      "M9 11V7a3 3 0 0 1 6 0v4",
      "M12 15v3"
    ]
  },
  "LogIn": {
    "paths": [
      "M10 4H5v16h5",
      "M14 8l4 4-4 4",
      "M18 12H9"
    ]
  },
  "LogOut": {
    "paths": [
      "M14 4h5v16h-5",
      "M10 8l-4 4 4 4",
      "M6 12h9"
    ]
  },
  "Mail": {
    "paths": [
      "M3 6h18v12H3z",
      "M3 7l9 6 9-6"
    ]
  },
  "Map": {
    "paths": [
      "M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6Z",
      "M9 4v14",
      "M15 6v14"
    ]
  },
  "MapPin": {
    "paths": [
      "M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z",
      "M12 8a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"
    ]
  },
  "Menu": {
    "paths": [
      "M4 7h16",
      "M4 12h16",
      "M4 17h16"
    ]
  },
  "MessageSquare": {
    "paths": [
      "M4 5h16v11H9l-5 4V5Z",
      "M8 9h8",
      "M8 12h5"
    ]
  },
  "MessageSquareText": {
    "paths": [
      "M4 5h16v11H9l-5 4V5Z",
      "M8 9h8",
      "M8 12h5"
    ]
  },
  "Mic": {
    "paths": [
      "M9 4a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0V4Z",
      "M6 11a6 6 0 0 0 12 0",
      "M12 17v4",
      "M9 21h6"
    ]
  },
  "MicOff": {
    "paths": [
      "M9 4a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0V4Z",
      "M6 11a6 6 0 0 0 12 0",
      "M12 17v4",
      "M9 21h6"
    ],
    "slash": true
  },
  "Minus": {
    "paths": [
      "M5 12h14"
    ]
  },
  "MinusCircle": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
    ],
    "badge": "minus"
  },
  "MoonStar": {
    "paths": [
      "M19 15A8 8 0 0 1 9 5 8 8 0 1 0 19 15Z"
    ]
  },
  "MoreHorizontal": {
    "paths": [
      "M5 12h.01",
      "M12 12h.01",
      "M19 12h.01"
    ]
  },
  "Navigation": {
    "paths": [
      "M12 3 20 20l-8-4-8 4 8-17Z"
    ]
  },
  "Orbit": {
    "paths": [
      "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z",
      "M4 12a8 4 0 1 0 16 0 8 4 0 1 0-16 0Z"
    ]
  },
  "Package": {
    "paths": [
      "M12 3 4 7v10l8 4 8-4V7l-8-4Z",
      "M4 7l8 4 8-4",
      "M8 5l8 4"
    ]
  },
  "PackageSearch": {
    "paths": [
      "M12 3 4 7v10l8 4 8-4V7l-8-4Z",
      "M4 7l8 4 8-4",
      "M8 5l8 4"
    ],
    "badge": "search"
  },
  "Palette": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 1.5-3.3 2 2 0 0 1 1.5-3.2H18a3 3 0 0 0 3-3A9 9 0 0 0 12 3Z",
      "M7 11h.01",
      "M10 7h.01",
      "M15 7h.01"
    ]
  },
  "PanelLeftClose": {
    "paths": [
      "M3 4h18v16H3z",
      "M9 4v16"
    ]
  },
  "PanelLeftOpen": {
    "paths": [
      "M3 4h18v16H3z",
      "M9 4v16"
    ]
  },
  "Paperclip": {
    "paths": [
      "M9 13l6-6a3 3 0 0 1 4 4l-8 8a5 5 0 0 1-7-7l8-8"
    ]
  },
  "PauseCircle": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
      "M9 9v6",
      "M15 9v6"
    ]
  },
  "PencilLine": {
    "paths": [
      "M4 20l4-1L19 8l-3-3L5 16l-1 4Z",
      "M14 7l3 3"
    ]
  },
  "Phone": {
    "paths": [
      "M6 4h4l2 5-3 2a11 11 0 0 0 4 4l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2Z"
    ]
  },
  "Pin": {
    "paths": [
      "M12 21v-7",
      "M8 4h8l-1 6 3 3H6l3-3-1-6Z"
    ]
  },
  "PlayCircle": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
      "M10 8l6 4-6 4V8Z"
    ]
  },
  "Plus": {
    "paths": [
      "M12 5v14",
      "M5 12h14"
    ]
  },
  "PlusSquare": {
    "paths": [
      "M4 4h16v16H4z"
    ],
    "badge": "plus"
  },
  "Printer": {
    "paths": [
      "M7 8V3h10v5",
      "M4 8h16v9h-3v4H7v-4H4V8Z",
      "M8 14h8"
    ]
  },
  "Quote": {
    "paths": [
      "M5 11V7a3 3 0 0 1 3-3h3v7H8c0 2 1 3 3 3v3c-3 0-6-2-6-6Z",
      "M15 11V7a3 3 0 0 1 3-3h1v7h-3c0 2 1 3 3 3v3c-3 0-5-2-5-6Z"
    ]
  },
  "ReceiptText": {
    "paths": [
      "M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z",
      "M9 8h6",
      "M9 12h6"
    ]
  },
  "RefreshCw": {
    "paths": [
      "M20 7v5h-5",
      "M4 17v-5h5",
      "M5.5 9A7 7 0 0 1 18 7l2 5",
      "M18.5 15A7 7 0 0 1 6 17l-2-5"
    ]
  },
  "RotateCcw": {
    "paths": [
      "M4 12a8 8 0 1 1 3 6.2",
      "M4 5v7h7"
    ]
  },
  "Route": {
    "paths": [
      "M6 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z",
      "M18 15a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z",
      "M6 9v4a4 4 0 0 0 4 4h8"
    ]
  },
  "Ruler": {
    "paths": [
      "M3 15 15 3l6 6L9 21l-6-6Z",
      "M7 11l2 2",
      "M11 7l2 2"
    ]
  },
  "Save": {
    "paths": [
      "M4 4h13l3 3v13H4V4Z",
      "M8 4v5h8V4",
      "M8 20v-6h8v6"
    ]
  },
  "Scale": {
    "paths": [
      "M12 4v16",
      "M5 8h14",
      "M5 8 2 15h6L5 8Z",
      "M19 8l-3 7h6l-3-7Z",
      "M8 20h8"
    ]
  },
  "Search": {
    "paths": [
      "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z",
      "M16 16l5 5"
    ]
  },
  "Send": {
    "paths": [
      "M3 11 21 4l-6 17-4-7-8-3Z",
      "M11 14 21 4"
    ]
  },
  "Server": {
    "paths": [
      "M4 4h16v7H4z",
      "M4 13h16v7H4z",
      "M8 7h.01",
      "M8 16h.01"
    ]
  },
  "Settings": {
    "paths": [
      "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
      "M12 2v3",
      "M12 19v3",
      "M2 12h3",
      "M19 12h3",
      "M5 5l2 2",
      "M17 17l2 2",
      "M19 5l-2 2",
      "M7 17l-2 2"
    ]
  },
  "Share": {
    "paths": [
      "M12 3v12",
      "M8 7l4-4 4 4",
      "M5 13v8h14v-8"
    ]
  },
  "Share2": {
    "paths": [
      "M12 3v12",
      "M8 7l4-4 4 4",
      "M5 13v8h14v-8"
    ]
  },
  "Shield": {
    "paths": [
      "M12 3 20 6v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Z"
    ]
  },
  "ShieldAlert": {
    "paths": [
      "M12 3 20 6v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Z"
    ],
    "badge": "!"
  },
  "ShieldCheck": {
    "paths": [
      "M12 3 20 6v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3Z"
    ],
    "badge": "check"
  },
  "Signal": {
    "paths": [
      "M4 19v-3",
      "M9 19v-7",
      "M14 19V8",
      "M19 19V4"
    ]
  },
  "Siren": {
    "paths": [
      "M7 18V10a5 5 0 0 1 10 0v8H7Z",
      "M4 18h16",
      "M12 3v2",
      "M5 7l1.5 1.5",
      "M19 7l-1.5 1.5"
    ]
  },
  "Sliders": {
    "paths": [
      "M4 7h16",
      "M4 12h16",
      "M4 17h16",
      "M9 5v4",
      "M15 10v4",
      "M8 15v4"
    ]
  },
  "SlidersHorizontal": {
    "paths": [
      "M4 7h16",
      "M4 12h16",
      "M4 17h16",
      "M9 5v4",
      "M15 10v4",
      "M8 15v4"
    ]
  },
  "Smartphone": {
    "paths": [
      "M7 2h10v20H7z",
      "M11 19h2"
    ]
  },
  "Sparkles": {
    "paths": [
      "M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z",
      "M19 16l.7 2.3L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.7L19 16Z"
    ]
  },
  "Square": {
    "paths": [
      "M4 4h16v16H4z"
    ]
  },
  "Star": {
    "paths": [
      "M12 3l2.7 5.8 6.3.9-4.5 4.5 1 6.3L12 17.5 6.5 20.5l1-6.3L3 9.7l6.3-.9L12 3Z"
    ]
  },
  "Stethoscope": {
    "paths": [
      "M6 3v6a4 4 0 0 0 8 0V3",
      "M10 13v2a4 4 0 0 0 8 0v-2",
      "M18 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"
    ]
  },
  "StickyNote": {
    "paths": [
      "M4 4h16v11l-5 5H4V4Z",
      "M15 20v-5h5"
    ]
  },
  "Table": {
    "paths": [
      "M3 4h18v16H3z",
      "M3 9h18",
      "M3 14h18",
      "M10 4v16",
      "M16 4v16"
    ]
  },
  "Target": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z",
      "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z",
      "M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z"
    ]
  },
  "Terminal": {
    "paths": [
      "M4 4h16v16H4z",
      "M8 9l3 3-3 3",
      "M13 15h4"
    ]
  },
  "Trash2": {
    "paths": [
      "M4 7h16",
      "M9 7V4h6v3",
      "M6 7l1 14h10l1-14",
      "M10 11v7",
      "M14 11v7"
    ]
  },
  "TrendingUp": {
    "paths": [
      "M3 17 9 11l4 4 8-8",
      "M15 7h6v6"
    ]
  },
  "Trophy": {
    "paths": [
      "M7 4h10v6a5 5 0 0 1-10 0V4Z",
      "M7 6H4v2a3 3 0 0 0 3 3",
      "M17 6h3v2a3 3 0 0 1-3 3",
      "M12 15v4",
      "M8 20h8"
    ]
  },
  "Truck": {
    "paths": [
      "M3 6h11v11H3z",
      "M14 9h4l3 3v5h-7",
      "M7 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
      "M18 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"
    ]
  },
  "Type": {
    "paths": [
      "M4 6V4h16v2",
      "M12 4v16",
      "M9 20h6"
    ]
  },
  "Unlock": {
    "paths": [
      "M6 11h12v10H6z",
      "M9 11V7a3 3 0 0 1 6 0",
      "M12 15v3"
    ]
  },
  "Unplug": {
    "paths": [
      "M9 3v5",
      "M15 3v5",
      "M6 8h12v3a6 6 0 0 1-12 0V8Z",
      "M12 17v4"
    ]
  },
  "Upload": {
    "paths": [
      "M12 16V4",
      "M7 9l5-5 5 5",
      "M4 20h16"
    ]
  },
  "UserCheck": {
    "paths": [
      "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
      "M5 21c0-4 3-6 7-6s7 2 7 6"
    ],
    "badge": "check"
  },
  "UserPlus": {
    "paths": [
      "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
      "M5 21c0-4 3-6 7-6s7 2 7 6"
    ],
    "plus": true
  },
  "UserRound": {
    "paths": [
      "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z",
      "M5 21c0-4 3-6 7-6s7 2 7 6"
    ]
  },
  "Users": {
    "paths": [
      "M9 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z",
      "M3 20c0-3.3 2.7-5 6-5s6 1.7 6 5",
      "M16 5a3 3 0 0 1 0 6",
      "M17 15c2.3.4 4 2 4 5"
    ]
  },
  "Volume2": {
    "paths": [
      "M4 9h4l5-4v14l-5-4H4V9Z",
      "M17 8a5 5 0 0 1 0 8",
      "M19 5a9 9 0 0 1 0 14"
    ]
  },
  "VolumeX": {
    "paths": [
      "M4 9h4l5-4v14l-5-4H4V9Z",
      "M17 8a5 5 0 0 1 0 8",
      "M19 5a9 9 0 0 1 0 14"
    ],
    "slash": true
  },
  "Wallet": {
    "paths": [
      "M4 7h15v13H4z",
      "M4 7V5h12",
      "M15 13h5v4h-5a2 2 0 0 1 0-4Z"
    ]
  },
  "Wand2": {
    "paths": [
      "M4 20 18 6",
      "M15 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3Z",
      "M5 4v3",
      "M4 5.5h3"
    ]
  },
  "Waves": {
    "paths": [
      "M3 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0",
      "M3 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0",
      "M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0"
    ]
  },
  "Wifi": {
    "paths": [
      "M3 9a13 13 0 0 1 18 0",
      "M6 12.5a8.5 8.5 0 0 1 12 0",
      "M9.5 16a3.5 3.5 0 0 1 5 0",
      "M12 19h.01"
    ]
  },
  "WifiOff": {
    "paths": [
      "M3 9a13 13 0 0 1 18 0",
      "M6 12.5a8.5 8.5 0 0 1 12 0",
      "M9.5 16a3.5 3.5 0 0 1 5 0",
      "M12 19h.01"
    ],
    "slash": true
  },
  "Wrench": {
    "paths": [
      "M20 5a5 5 0 0 1-6.5 6.5L6 19l-2-2 7.5-7.5A5 5 0 0 1 17 3l-3 3 2 2 3-3a5 5 0 0 1 1 0Z"
    ]
  },
  "X": {
    "paths": [
      "M6 6l12 12",
      "M18 6 6 18"
    ]
  },
  "XCircle": {
    "paths": [
      "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z"
    ],
    "badge": "x"
  },
  "Zap": {
    "paths": [
      "M13 3 5 14h6l-1 7 9-11h-6l0-7Z"
    ]
  },
  "ZoomIn": {
    "paths": [
      "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z",
      "M16 16l5 5",
      "M8 11h6",
      "M11 8v6"
    ]
  },
  "ZoomOut": {
    "paths": [
      "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z",
      "M16 16l5 5",
      "M8 11h6",
      "M11 8v6"
    ]
  }
};

const buildGlyph = (name: string): GlyphSpec => ICON_SPECS[name] ?? { paths: [...GLYPHS.circle] };

export const KarmSvgIcon = React.forwardRef<SVGSVGElement, KarmSvgIconProps & { glyph?: string }>(
  ({ size = 24, strokeWidth = 1.9, absoluteStrokeWidth, color, glyph, className, children, ...props }, ref) => {
    const spec = buildGlyph(glyph ?? 'circle');
    const numericSize = typeof size === 'number' ? size : Number.parseInt(String(size), 10) || 24;
    const numericStroke = typeof strokeWidth === 'number' ? strokeWidth : Number.parseFloat(String(strokeWidth)) || 1.9;
    const resolvedStroke = absoluteStrokeWidth ? (numericStroke * 24) / numericSize : numericStroke;
    const paths: string[] = [...spec.paths];
    if (spec.badge && BADGES[spec.badge]) paths.push(...BADGES[spec.badge]);
    if (spec.plus) paths.push('M17 4v6', 'M14 7h6');
    if (spec.slash) paths.push('M3 3l18 18');
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color ?? 'currentColor'}
        strokeWidth={resolvedStroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
        aria-hidden={props['aria-label'] || props['aria-labelledby'] ? undefined : true}
        className={className ? `karm-svg-icon ${className}` : 'karm-svg-icon'}
        transform={spec.mirrorX ? 'scale(-1 1) translate(-24 0)' : undefined}
        {...props}
      >
        {paths.map((d, index) => (
          <path key={index} d={d} />
        ))}
        {children}
      </svg>
    );
  },
);
KarmSvgIcon.displayName = 'KarmSvgIcon';

export const Activity = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Activity" {...props} />);
Activity.displayName = 'KarmIcon:Activity';

export const AlertCircle = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="AlertCircle" {...props} />);
AlertCircle.displayName = 'KarmIcon:AlertCircle';

export const AlertTriangle = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="AlertTriangle" {...props} />);
AlertTriangle.displayName = 'KarmIcon:AlertTriangle';

export const ArrowDown = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ArrowDown" {...props} />);
ArrowDown.displayName = 'KarmIcon:ArrowDown';

export const ArrowDownLeft = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ArrowDownLeft" {...props} />);
ArrowDownLeft.displayName = 'KarmIcon:ArrowDownLeft';

export const ArrowDownRight = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ArrowDownRight" {...props} />);
ArrowDownRight.displayName = 'KarmIcon:ArrowDownRight';

export const ArrowLeft = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ArrowLeft" {...props} />);
ArrowLeft.displayName = 'KarmIcon:ArrowLeft';

export const ArrowRight = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ArrowRight" {...props} />);
ArrowRight.displayName = 'KarmIcon:ArrowRight';

export const ArrowRightLeft = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ArrowRightLeft" {...props} />);
ArrowRightLeft.displayName = 'KarmIcon:ArrowRightLeft';

export const ArrowUp = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ArrowUp" {...props} />);
ArrowUp.displayName = 'KarmIcon:ArrowUp';

export const ArrowUpRight = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ArrowUpRight" {...props} />);
ArrowUpRight.displayName = 'KarmIcon:ArrowUpRight';

export const Award = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Award" {...props} />);
Award.displayName = 'KarmIcon:Award';

export const Ban = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Ban" {...props} />);
Ban.displayName = 'KarmIcon:Ban';

export const Banknote = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Banknote" {...props} />);
Banknote.displayName = 'KarmIcon:Banknote';

export const BarChart3 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="BarChart3" {...props} />);
BarChart3.displayName = 'KarmIcon:BarChart3';

export const Bell = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Bell" {...props} />);
Bell.displayName = 'KarmIcon:Bell';

export const BellPlus = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="BellPlus" {...props} />);
BellPlus.displayName = 'KarmIcon:BellPlus';

export const BookOpen = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="BookOpen" {...props} />);
BookOpen.displayName = 'KarmIcon:BookOpen';

export const Bookmark = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Bookmark" {...props} />);
Bookmark.displayName = 'KarmIcon:Bookmark';

export const BookmarkPlus = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="BookmarkPlus" {...props} />);
BookmarkPlus.displayName = 'KarmIcon:BookmarkPlus';

export const Bot = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Bot" {...props} />);
Bot.displayName = 'KarmIcon:Bot';

export const Boxes = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Boxes" {...props} />);
Boxes.displayName = 'KarmIcon:Boxes';

export const Brain = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Brain" {...props} />);
Brain.displayName = 'KarmIcon:Brain';

export const BrainCircuit = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="BrainCircuit" {...props} />);
BrainCircuit.displayName = 'KarmIcon:BrainCircuit';

export const BriefcaseBusiness = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="BriefcaseBusiness" {...props} />);
BriefcaseBusiness.displayName = 'KarmIcon:BriefcaseBusiness';

export const Building2 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Building2" {...props} />);
Building2.displayName = 'KarmIcon:Building2';

export const Calculator = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Calculator" {...props} />);
Calculator.displayName = 'KarmIcon:Calculator';

export const Calendar = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Calendar" {...props} />);
Calendar.displayName = 'KarmIcon:Calendar';

export const CalendarClock = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="CalendarClock" {...props} />);
CalendarClock.displayName = 'KarmIcon:CalendarClock';

export const CalendarDays = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="CalendarDays" {...props} />);
CalendarDays.displayName = 'KarmIcon:CalendarDays';

export const CalendarPlus = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="CalendarPlus" {...props} />);
CalendarPlus.displayName = 'KarmIcon:CalendarPlus';

export const Camera = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Camera" {...props} />);
Camera.displayName = 'KarmIcon:Camera';

export const Check = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Check" {...props} />);
Check.displayName = 'KarmIcon:Check';

export const CheckCheck = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="CheckCheck" {...props} />);
CheckCheck.displayName = 'KarmIcon:CheckCheck';

export const CheckCircle2 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="CheckCircle2" {...props} />);
CheckCircle2.displayName = 'KarmIcon:CheckCircle2';

export const CheckSquare = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="CheckSquare" {...props} />);
CheckSquare.displayName = 'KarmIcon:CheckSquare';

export const ChevronDown = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ChevronDown" {...props} />);
ChevronDown.displayName = 'KarmIcon:ChevronDown';

export const ChevronLeft = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ChevronLeft" {...props} />);
ChevronLeft.displayName = 'KarmIcon:ChevronLeft';

export const ChevronRight = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ChevronRight" {...props} />);
ChevronRight.displayName = 'KarmIcon:ChevronRight';

export const ChevronUp = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ChevronUp" {...props} />);
ChevronUp.displayName = 'KarmIcon:ChevronUp';

export const Circle = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Circle" {...props} />);
Circle.displayName = 'KarmIcon:Circle';

export const CircleAlert = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="CircleAlert" {...props} />);
CircleAlert.displayName = 'KarmIcon:CircleAlert';

export const CircleGauge = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="CircleGauge" {...props} />);
CircleGauge.displayName = 'KarmIcon:CircleGauge';

export const CircleHelp = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="CircleHelp" {...props} />);
CircleHelp.displayName = 'KarmIcon:CircleHelp';

export const ClipboardCheck = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ClipboardCheck" {...props} />);
ClipboardCheck.displayName = 'KarmIcon:ClipboardCheck';

export const ClipboardCopy = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ClipboardCopy" {...props} />);
ClipboardCopy.displayName = 'KarmIcon:ClipboardCopy';

export const ClipboardList = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ClipboardList" {...props} />);
ClipboardList.displayName = 'KarmIcon:ClipboardList';

export const Clock = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Clock" {...props} />);
Clock.displayName = 'KarmIcon:Clock';

export const Clock3 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Clock3" {...props} />);
Clock3.displayName = 'KarmIcon:Clock3';

export const Cloud = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Cloud" {...props} />);
Cloud.displayName = 'KarmIcon:Cloud';

export const CloudOff = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="CloudOff" {...props} />);
CloudOff.displayName = 'KarmIcon:CloudOff';

export const CloudUpload = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="CloudUpload" {...props} />);
CloudUpload.displayName = 'KarmIcon:CloudUpload';

export const Command = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Command" {...props} />);
Command.displayName = 'KarmIcon:Command';

export const Compass = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Compass" {...props} />);
Compass.displayName = 'KarmIcon:Compass';

export const Copy = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Copy" {...props} />);
Copy.displayName = 'KarmIcon:Copy';

export const Cpu = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Cpu" {...props} />);
Cpu.displayName = 'KarmIcon:Cpu';

export const Database = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Database" {...props} />);
Database.displayName = 'KarmIcon:Database';

export const Download = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Download" {...props} />);
Download.displayName = 'KarmIcon:Download';

export const Edit3 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Edit3" {...props} />);
Edit3.displayName = 'KarmIcon:Edit3';

export const Eraser = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Eraser" {...props} />);
Eraser.displayName = 'KarmIcon:Eraser';

export const ExternalLink = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ExternalLink" {...props} />);
ExternalLink.displayName = 'KarmIcon:ExternalLink';

export const Eye = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Eye" {...props} />);
Eye.displayName = 'KarmIcon:Eye';

export const EyeOff = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="EyeOff" {...props} />);
EyeOff.displayName = 'KarmIcon:EyeOff';

export const Factory = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Factory" {...props} />);
Factory.displayName = 'KarmIcon:Factory';

export const Feather = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Feather" {...props} />);
Feather.displayName = 'KarmIcon:Feather';

export const FileArchive = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="FileArchive" {...props} />);
FileArchive.displayName = 'KarmIcon:FileArchive';

export const FileCheck2 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="FileCheck2" {...props} />);
FileCheck2.displayName = 'KarmIcon:FileCheck2';

export const FilePlus2 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="FilePlus2" {...props} />);
FilePlus2.displayName = 'KarmIcon:FilePlus2';

export const FileScan = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="FileScan" {...props} />);
FileScan.displayName = 'KarmIcon:FileScan';

export const FileSpreadsheet = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="FileSpreadsheet" {...props} />);
FileSpreadsheet.displayName = 'KarmIcon:FileSpreadsheet';

export const FileText = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="FileText" {...props} />);
FileText.displayName = 'KarmIcon:FileText';

export const Files = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Files" {...props} />);
Files.displayName = 'KarmIcon:Files';

export const Flame = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Flame" {...props} />);
Flame.displayName = 'KarmIcon:Flame';

export const FlaskConical = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="FlaskConical" {...props} />);
FlaskConical.displayName = 'KarmIcon:FlaskConical';

export const FolderOpen = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="FolderOpen" {...props} />);
FolderOpen.displayName = 'KarmIcon:FolderOpen';

export const FormInput = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="FormInput" {...props} />);
FormInput.displayName = 'KarmIcon:FormInput';

export const Fuel = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Fuel" {...props} />);
Fuel.displayName = 'KarmIcon:Fuel';

export const Gauge = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Gauge" {...props} />);
Gauge.displayName = 'KarmIcon:Gauge';

export const Globe = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Globe" {...props} />);
Globe.displayName = 'KarmIcon:Globe';

export const Globe2 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Globe2" {...props} />);
Globe2.displayName = 'KarmIcon:Globe2';

export const GripHorizontal = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="GripHorizontal" {...props} />);
GripHorizontal.displayName = 'KarmIcon:GripHorizontal';

export const Handshake = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Handshake" {...props} />);
Handshake.displayName = 'KarmIcon:Handshake';

export const HardDrive = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="HardDrive" {...props} />);
HardDrive.displayName = 'KarmIcon:HardDrive';

export const HardHat = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="HardHat" {...props} />);
HardHat.displayName = 'KarmIcon:HardHat';

export const Hash = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Hash" {...props} />);
Hash.displayName = 'KarmIcon:Hash';

export const HelpCircle = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="HelpCircle" {...props} />);
HelpCircle.displayName = 'KarmIcon:HelpCircle';

export const History = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="History" {...props} />);
History.displayName = 'KarmIcon:History';

export const ImageOff = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ImageOff" {...props} />);
ImageOff.displayName = 'KarmIcon:ImageOff';

export const KeyRound = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="KeyRound" {...props} />);
KeyRound.displayName = 'KarmIcon:KeyRound';

export const Landmark = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Landmark" {...props} />);
Landmark.displayName = 'KarmIcon:Landmark';

export const Languages = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Languages" {...props} />);
Languages.displayName = 'KarmIcon:Languages';

export const Layers = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Layers" {...props} />);
Layers.displayName = 'KarmIcon:Layers';

export const LayoutDashboard = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="LayoutDashboard" {...props} />);
LayoutDashboard.displayName = 'KarmIcon:LayoutDashboard';

export const LayoutGrid = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="LayoutGrid" {...props} />);
LayoutGrid.displayName = 'KarmIcon:LayoutGrid';

export const Leaf = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Leaf" {...props} />);
Leaf.displayName = 'KarmIcon:Leaf';

export const Lightbulb = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Lightbulb" {...props} />);
Lightbulb.displayName = 'KarmIcon:Lightbulb';

export const ListChecks = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ListChecks" {...props} />);
ListChecks.displayName = 'KarmIcon:ListChecks';

export const Loader2 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Loader2" {...props} />);
Loader2.displayName = 'KarmIcon:Loader2';

export const Lock = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Lock" {...props} />);
Lock.displayName = 'KarmIcon:Lock';

export const LockKeyhole = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="LockKeyhole" {...props} />);
LockKeyhole.displayName = 'KarmIcon:LockKeyhole';

export const LogIn = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="LogIn" {...props} />);
LogIn.displayName = 'KarmIcon:LogIn';

export const LogOut = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="LogOut" {...props} />);
LogOut.displayName = 'KarmIcon:LogOut';

export const Mail = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Mail" {...props} />);
Mail.displayName = 'KarmIcon:Mail';

export const Map = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Map" {...props} />);
Map.displayName = 'KarmIcon:Map';

export const MapPin = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="MapPin" {...props} />);
MapPin.displayName = 'KarmIcon:MapPin';

export const Menu = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Menu" {...props} />);
Menu.displayName = 'KarmIcon:Menu';

export const MessageSquare = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="MessageSquare" {...props} />);
MessageSquare.displayName = 'KarmIcon:MessageSquare';

export const MessageSquareText = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="MessageSquareText" {...props} />);
MessageSquareText.displayName = 'KarmIcon:MessageSquareText';

export const Mic = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Mic" {...props} />);
Mic.displayName = 'KarmIcon:Mic';

export const MicOff = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="MicOff" {...props} />);
MicOff.displayName = 'KarmIcon:MicOff';

export const Minus = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Minus" {...props} />);
Minus.displayName = 'KarmIcon:Minus';

export const MinusCircle = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="MinusCircle" {...props} />);
MinusCircle.displayName = 'KarmIcon:MinusCircle';

export const MoonStar = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="MoonStar" {...props} />);
MoonStar.displayName = 'KarmIcon:MoonStar';

export const MoreHorizontal = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="MoreHorizontal" {...props} />);
MoreHorizontal.displayName = 'KarmIcon:MoreHorizontal';

export const Navigation = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Navigation" {...props} />);
Navigation.displayName = 'KarmIcon:Navigation';

export const Orbit = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Orbit" {...props} />);
Orbit.displayName = 'KarmIcon:Orbit';

export const Package = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Package" {...props} />);
Package.displayName = 'KarmIcon:Package';

export const PackageSearch = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="PackageSearch" {...props} />);
PackageSearch.displayName = 'KarmIcon:PackageSearch';

export const Palette = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Palette" {...props} />);
Palette.displayName = 'KarmIcon:Palette';

export const PanelLeftClose = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="PanelLeftClose" {...props} />);
PanelLeftClose.displayName = 'KarmIcon:PanelLeftClose';

export const PanelLeftOpen = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="PanelLeftOpen" {...props} />);
PanelLeftOpen.displayName = 'KarmIcon:PanelLeftOpen';

export const Paperclip = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Paperclip" {...props} />);
Paperclip.displayName = 'KarmIcon:Paperclip';

export const PauseCircle = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="PauseCircle" {...props} />);
PauseCircle.displayName = 'KarmIcon:PauseCircle';

export const PencilLine = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="PencilLine" {...props} />);
PencilLine.displayName = 'KarmIcon:PencilLine';

export const Phone = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Phone" {...props} />);
Phone.displayName = 'KarmIcon:Phone';

export const Pin = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Pin" {...props} />);
Pin.displayName = 'KarmIcon:Pin';

export const PlayCircle = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="PlayCircle" {...props} />);
PlayCircle.displayName = 'KarmIcon:PlayCircle';

export const Plus = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Plus" {...props} />);
Plus.displayName = 'KarmIcon:Plus';

export const PlusSquare = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="PlusSquare" {...props} />);
PlusSquare.displayName = 'KarmIcon:PlusSquare';

export const Printer = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Printer" {...props} />);
Printer.displayName = 'KarmIcon:Printer';

export const Quote = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Quote" {...props} />);
Quote.displayName = 'KarmIcon:Quote';

export const ReceiptText = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ReceiptText" {...props} />);
ReceiptText.displayName = 'KarmIcon:ReceiptText';

export const RefreshCw = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="RefreshCw" {...props} />);
RefreshCw.displayName = 'KarmIcon:RefreshCw';

export const RotateCcw = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="RotateCcw" {...props} />);
RotateCcw.displayName = 'KarmIcon:RotateCcw';

export const Route = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Route" {...props} />);
Route.displayName = 'KarmIcon:Route';

export const Ruler = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Ruler" {...props} />);
Ruler.displayName = 'KarmIcon:Ruler';

export const Save = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Save" {...props} />);
Save.displayName = 'KarmIcon:Save';

export const Scale = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Scale" {...props} />);
Scale.displayName = 'KarmIcon:Scale';

export const Search = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Search" {...props} />);
Search.displayName = 'KarmIcon:Search';

export const Send = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Send" {...props} />);
Send.displayName = 'KarmIcon:Send';

export const Server = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Server" {...props} />);
Server.displayName = 'KarmIcon:Server';

export const Settings = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Settings" {...props} />);
Settings.displayName = 'KarmIcon:Settings';

export const Share = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Share" {...props} />);
Share.displayName = 'KarmIcon:Share';

export const Share2 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Share2" {...props} />);
Share2.displayName = 'KarmIcon:Share2';

export const Shield = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Shield" {...props} />);
Shield.displayName = 'KarmIcon:Shield';

export const ShieldAlert = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ShieldAlert" {...props} />);
ShieldAlert.displayName = 'KarmIcon:ShieldAlert';

export const ShieldCheck = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ShieldCheck" {...props} />);
ShieldCheck.displayName = 'KarmIcon:ShieldCheck';

export const Signal = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Signal" {...props} />);
Signal.displayName = 'KarmIcon:Signal';

export const Siren = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Siren" {...props} />);
Siren.displayName = 'KarmIcon:Siren';

export const Sliders = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Sliders" {...props} />);
Sliders.displayName = 'KarmIcon:Sliders';

export const SlidersHorizontal = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="SlidersHorizontal" {...props} />);
SlidersHorizontal.displayName = 'KarmIcon:SlidersHorizontal';

export const Smartphone = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Smartphone" {...props} />);
Smartphone.displayName = 'KarmIcon:Smartphone';

export const Sparkles = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Sparkles" {...props} />);
Sparkles.displayName = 'KarmIcon:Sparkles';

export const Square = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Square" {...props} />);
Square.displayName = 'KarmIcon:Square';

export const Star = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Star" {...props} />);
Star.displayName = 'KarmIcon:Star';

export const Stethoscope = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Stethoscope" {...props} />);
Stethoscope.displayName = 'KarmIcon:Stethoscope';

export const StickyNote = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="StickyNote" {...props} />);
StickyNote.displayName = 'KarmIcon:StickyNote';

export const Table = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Table" {...props} />);
Table.displayName = 'KarmIcon:Table';

export const Target = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Target" {...props} />);
Target.displayName = 'KarmIcon:Target';

export const Terminal = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Terminal" {...props} />);
Terminal.displayName = 'KarmIcon:Terminal';

export const Trash2 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Trash2" {...props} />);
Trash2.displayName = 'KarmIcon:Trash2';

export const TrendingUp = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="TrendingUp" {...props} />);
TrendingUp.displayName = 'KarmIcon:TrendingUp';

export const Trophy = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Trophy" {...props} />);
Trophy.displayName = 'KarmIcon:Trophy';

export const Truck = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Truck" {...props} />);
Truck.displayName = 'KarmIcon:Truck';

export const Type = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Type" {...props} />);
Type.displayName = 'KarmIcon:Type';

export const Unlock = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Unlock" {...props} />);
Unlock.displayName = 'KarmIcon:Unlock';

export const Unplug = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Unplug" {...props} />);
Unplug.displayName = 'KarmIcon:Unplug';

export const Upload = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Upload" {...props} />);
Upload.displayName = 'KarmIcon:Upload';

export const UserCheck = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="UserCheck" {...props} />);
UserCheck.displayName = 'KarmIcon:UserCheck';

export const UserPlus = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="UserPlus" {...props} />);
UserPlus.displayName = 'KarmIcon:UserPlus';

export const UserRound = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="UserRound" {...props} />);
UserRound.displayName = 'KarmIcon:UserRound';

export const Users = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Users" {...props} />);
Users.displayName = 'KarmIcon:Users';

export const Volume2 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Volume2" {...props} />);
Volume2.displayName = 'KarmIcon:Volume2';

export const VolumeX = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="VolumeX" {...props} />);
VolumeX.displayName = 'KarmIcon:VolumeX';

export const Wallet = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Wallet" {...props} />);
Wallet.displayName = 'KarmIcon:Wallet';

export const Wand2 = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Wand2" {...props} />);
Wand2.displayName = 'KarmIcon:Wand2';

export const Waves = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Waves" {...props} />);
Waves.displayName = 'KarmIcon:Waves';

export const Wifi = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Wifi" {...props} />);
Wifi.displayName = 'KarmIcon:Wifi';

export const WifiOff = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="WifiOff" {...props} />);
WifiOff.displayName = 'KarmIcon:WifiOff';

export const Wrench = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Wrench" {...props} />);
Wrench.displayName = 'KarmIcon:Wrench';

export const X = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="X" {...props} />);
X.displayName = 'KarmIcon:X';

export const XCircle = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="XCircle" {...props} />);
XCircle.displayName = 'KarmIcon:XCircle';

export const Zap = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="Zap" {...props} />);
Zap.displayName = 'KarmIcon:Zap';

export const ZoomIn = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ZoomIn" {...props} />);
ZoomIn.displayName = 'KarmIcon:ZoomIn';

export const ZoomOut = React.forwardRef<SVGSVGElement, KarmSvgIconProps>((props, ref) => <KarmSvgIcon ref={ref} glyph="ZoomOut" {...props} />);
ZoomOut.displayName = 'KarmIcon:ZoomOut';
