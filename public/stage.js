/*
 * The stage a written scene plays on. It runs in a worker inside a sandboxed frame with no origin, no network
 * and no storage (see src/core/stage.ts), because the scenes are code written by a model.
 * A scene defines draw(t); everything it may use is in `kit` below and described to the model in src/server/scene-prompt.ts.
 */
"use strict";

const ICONS = {
  "check": "M20 6 9 17l-5-5",
  "cross": "M18 6 6 18M6 6l12 12",
  "heart": "M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5",
  "star": "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z",
  "clock": "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M12 6v6l4 2",
  "rupee": "M14 20l-8-8h4c5.333 0 5.333-8 0-8M6 4h12M6 8h12",
  "dollar": "M12 3v18M17 5H9.5a1 1 0 0 0 0 7h5a1 1 0 0 1 0 7H6",
  "chart": "M3 3v16a2 2 0 0 0 2 2h16M18 17V9M13 17V5M8 17v-3",
  "up": "M16 7h6v6M22 7l-8.5 8.5-5-5L2 17",
  "down": "M16 17h6v-6M22 17l-8.5-8.5-5 5L2 7",
  "lock": "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-7a2 2 0 0 1 2 -2zM7 11V7a5 5 0 0 1 10 0v4",
  "bell": "M10.268 21a2 2 0 0 0 3.464 0M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326",
  "mail": "M22 7l-8.991 5.727a2 2 0 0 1-2.009 0L2 7M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2z",
  "camera": "M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4zM9 13a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
  "play": "M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z",
  "search": "M21 21l-4.34-4.34M3 11a8 8 0 1 0 16 0a8 8 0 1 0 -16 0",
  "home": "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  "user": "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M8 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0",
  "users": "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3.128a4 4 0 0 1 0 7.744M22 21v-2a4 4 0 0 0-3-3.87M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0",
  "phone": "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2v-16a2 2 0 0 1 2 -2zM12 18h.01",
  "bolt": "M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z",
  "fire": "M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4",
  "idea": "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5M9 18h6M10 22h4",
  "cart": "M2.05 2.05l1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25M16 20a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M6 20a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
  "pin": "M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0M9 10a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
  "book": "M12 5v16M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z",
  "code": "M16 18l6-6-6-6M8 6l-6 6 6 6",
  "globe": "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20",
  "calendar": "M8 2v3M16 2v3M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2zM3 9h18",
  "warning": "M21.73 18l-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01",
  "arrow": "M5 12h14M12 5l7 7-7 7",
  "arrowUp": "M5 12l7-7 7 7M12 19V5",
  "arrowDown": "M12 5v14M19 12l-7 7-7-7",
  "comment": "M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719",
  "like": "M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88M7 10v12",
  "dislike": "M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88M17 14V2",
  "eye": "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
  "send": "M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04zM20.7 3.3 9.34 14.66",
  "gift": "M12 7v14M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5M4 7h16a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-2a1 1 0 0 1 1 -1z",
  "trophy": "M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3M4 22h16M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1zM6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3",
  "target": "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M6 12a6 6 0 1 0 12 0a6 6 0 1 0 -12 0M10 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
  "rocket": "M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09M9 12a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.4 22.4 0 0 1-4 2zM9 12H4s.55-3.03 2-4c1.62-1.08 5 .05 5 .05",
  "coffee": "M10 2v2M14 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1M6 2v2",
  "wallet": "M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4",
  "laptop": "M18 5a2 2 0 0 1 2 2v8.526a2 2 0 0 0 .212.897l1.068 2.127a1 1 0 0 1-.9 1.45H3.62a1 1 0 0 1-.9-1.45l1.068-2.127A2 2 0 0 0 4 15.526V7a2 2 0 0 1 2-2zM20.054 15.987H3.946",
  "mic": "M12 19v3M19 10v2a7 7 0 0 1-14 0v-2M12 2h0a3 3 0 0 1 3 3v7a3 3 0 0 1 -3 3h0a3 3 0 0 1 -3 -3v-7a3 3 0 0 1 3 -3z",
  "music": "M21 16V3a1 1 0 0 0-1.28-.96l-10 2.917a1 1 0 0 0-.72.96V19M15 16a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M3 19a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
  "image": "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2zM7 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21",
  "settings": "M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
  "trash": "M10 11v6M14 11v6M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",
  "plus": "M5 12h14M12 5v14",
  "minus": "M5 12h14",
  "question": "M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5M12 17h.01",
  "percent": "M19 5L5 19M4 6.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M15 17.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0",
  "brain": "M12 18V5M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4M17.707 6.294A3 3 0 1 0 12 5a3 3 0 1 0-5.707 1.294M17.996 5.125a4 4 0 0 1 2.526 5.77M18 18a4 4 0 0 0 2-7.465M19.967 17.482a4 4 0 1 1-7.967.517 4 4 0 1 1-7.967-.517M6 18a4 4 0 0 1-2-7.465M6.004 5.125a4 4 0 0 0-2.526 5.77",
  "pen": "M13 21h8M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
  "hand": "M18 11V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2M14 10V4a2 2 0 0 0-2-2 2 2 0 0 0-2 2v2M10 10.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v8M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15",
  "sparkles": "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594zM20 2v4M22 4h-4M2 20a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
  "moon": "M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401",
  "sun": "M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41",
  "car": "M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M9 17h6M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
  "plane": "M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2",
  "degree": "M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0zM22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5",
  "work": "M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-16a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2z",
  "building": "M12 10h.01M12 14h.01M12 6h.01M16 10h.01M16 14h.01M16 6h.01M8 10h.01M8 14h.01M8 6h.01M9 22v-3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-16a2 2 0 0 1 2 -2z",
  "shield": "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z",
  "lowBattery": "M22 14v-4M6 14v-4M4 6h12a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-8a2 2 0 0 1 2 -2z",
  "hourglass": "M5 22h14M5 2h14M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2",
  "repeat": "M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3",
  "share": "M15 5a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M3 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M15 19a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M8.59 13.51L15.42 17.49M15.41 6.51L8.59 10.49",
  "bookmark": "M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z",
  "link": "M11 6l1.5-1.5a5 5 0 0 1 8.415 3.51A5 5 0 0 1 19.5 11.5L18 13M13 18l-1.5 1.5a5 5 0 0 1-8.415-3.51A5 5 0 0 1 4.5 12.5L6 11M9 15l6-6",
  "file": "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2zM14 2v5a1 1 0 0 0 1 1h5M10 9H8M16 13H8M16 17H8",
  "list": "M3 5h.01M3 12h.01M3 19h.01M8 5h13M8 12h13M8 19h13",
  "key": "M2 21l9.6-9.6M7.5 15.5l2.3 2.3a1 1 0 0 1 0 1.4l-2.1 2.1a1 1 0 0 1-1.4 0L4 19M10 7.5a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0 -11 0"
};

const FACES = {
  condensed: { display: '"Barlow Condensed", Khand', weight: 700, tight: 0.92 },
  round: { display: '"Baloo 2"', weight: 800, tight: 1 },
  serif: { display: '"Rozha One"', weight: 400, tight: 1 },
};

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, p) => a + (b - a) * p;
const prog = (t, from, to) => clamp((t - from) / Math.max(1e-6, to - from));
const out = (p) => 1 - (1 - clamp(p)) ** 3;
const inOut = (p) => ((p = clamp(p)) < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2);
/** Seconds since something started, to 0..1 with a little overshoot. */
const spring = (t, k = 17, z = 0.52) => {
  if (t <= 0) return 0;
  const w = k * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * k * t) * (Math.cos(w * t) + ((z * k) / w) * Math.sin(w * t));
};
const wave = (t, hz = 1, amp = 1) => Math.sin(t * hz * Math.PI * 2) * amp;
const rnd = (i) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const plain = (w) => String(w).toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{M}\p{N}]/gu, "");

// A frame must look the same every time it is drawn, whatever was drawn before it.
let seed = 1;
Math.random = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};
Date.now = () => 0;
performance.now = () => 0;

function makeKit(c, stage) {
  const { w: W, h: H, seconds: D, words: WORDS, levels, colours: C, type, pics, safe: SAFE, locale } = stage;
  const face = FACES[type] ?? FACES.condensed;
  const sizes = new Map();
  const setFont = (size, font) => {
    c.font = font === "body" ? `600 ${size}px "DM Sans", Khand, sans-serif` : `${face.weight} ${size}px ${face.display}, "DM Sans", sans-serif`;
  };

  /** When a word, or the first word of a phrase, is said. */
  const at = (what, fallback = 0) => {
    const want = String(what).split(/\s+/).map(plain).filter(Boolean);
    if (!want.length) return fallback;
    const all = WORDS.map((w) => plain(w.text));
    for (let i = 0; i <= all.length - want.length; i++) if (want.every((w, k) => all[i + k] === w)) return WORDS[i].start;
    const i = all.findIndex((w) => w.startsWith(want[0]) || (w.length > 3 && want[0].startsWith(w)));
    return i >= 0 ? WORDS[i].start : fallback;
  };
  const loud = (t) => levels[clamp(Math.floor(t * 30), 0, levels.length - 1)] ?? 0;

  /** Draw around a point: inside `fn`, 0,0 is that point. */
  const at0 = (x, y, o, fn) => {
    const { scale = 1, rotate = 0, alpha = 1, sx = 1, sy = 1 } = o;
    if (alpha <= 0.002 || scale === 0) return;
    c.save();
    c.translate(x, y);
    c.rotate(rotate);
    c.scale(scale * sx, scale * sy);
    c.globalAlpha *= clamp(alpha);
    fn();
    c.restore();
  };
  const shade = (o) => {
    if (!o.shadow) return;
    const s = o.shadow === true ? 30 : o.shadow;
    c.shadowColor = "rgba(0,0,0,.28)";
    c.shadowBlur = s;
    c.shadowOffsetY = s * 0.4;
  };
  const paint = (o, path) => {
    c.save();
    if (o.alpha !== undefined) c.globalAlpha *= clamp(o.alpha);
    c.lineCap = "round";
    c.lineJoin = "round";
    if (o.fill) {
      shade(o);
      c.fillStyle = o.fill;
      if (path) c.fill(path);
      else c.fill();
      c.shadowColor = "transparent";
    }
    if (o.stroke) {
      c.strokeStyle = o.stroke;
      c.lineWidth = o.width ?? 6;
      if (o.dash) c.setLineDash(o.dash);
      if (path) c.stroke(path);
      else c.stroke();
    }
    c.restore();
  };
  /** x, y is the top left corner. */
  const rect = (x, y, w, h, o = {}) => {
    if (w <= 0 || h <= 0) return;
    c.beginPath();
    c.roundRect(x, y, w, h, Math.min(o.r ?? 0, w / 2, h / 2));
    paint(o.fill || o.stroke ? o : { ...o, fill: C.accent });
  };
  const circle = (x, y, r, o = {}) => {
    if (r <= 0) return;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    paint(o.fill || o.stroke ? o : { ...o, fill: C.accent });
  };
  /** A line through points, drawn on as p goes from 0 to 1. */
  const line = (points, o = {}) => {
    const p = clamp(o.p ?? 1);
    if (p <= 0 || points.length < 2) return;
    let all = points;
    if (o.curve && points.length > 2) {
      all = [];
      for (let i = 0; i < points.length - 1; i++) {
        const [a, b, d, e] = [points[i - 1] ?? points[i], points[i], points[i + 1], points[i + 2] ?? points[i + 1]];
        for (let k = 0; k < 16; k++) {
          const u = k / 16;
          const f = (n) =>
            0.5 * (2 * b[n] + (d[n] - a[n]) * u + (2 * a[n] - 5 * b[n] + 4 * d[n] - e[n]) * u * u + (3 * b[n] - a[n] - 3 * d[n] + e[n]) * u ** 3);
          all.push([f(0), f(1)]);
        }
      }
      all.push(points[points.length - 1]);
    }
    const parts = all.slice(1).map((q, i) => Math.hypot(q[0] - all[i][0], q[1] - all[i][1]));
    let left = parts.reduce((a, b) => a + b, 0) * p;
    c.beginPath();
    c.moveTo(all[0][0], all[0][1]);
    let tip = all[0];
    let from = all[0];
    for (let i = 0; i < parts.length && left > 0; i++) {
      const u = Math.min(1, left / Math.max(1e-6, parts[i]));
      from = all[i];
      tip = [lerp(all[i][0], all[i + 1][0], u), lerp(all[i][1], all[i + 1][1], u)];
      c.lineTo(tip[0], tip[1]);
      left -= parts[i];
    }
    const color = o.color ?? C.ink;
    const width = o.width ?? 10;
    paint({ stroke: color, width, dash: o.dash, alpha: o.alpha });
    if (o.arrow) {
      const a = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
      const s = width * 3;
      c.beginPath();
      c.moveTo(tip[0] - Math.cos(a - 0.6) * s, tip[1] - Math.sin(a - 0.6) * s);
      c.lineTo(tip[0], tip[1]);
      c.lineTo(tip[0] - Math.cos(a + 0.6) * s, tip[1] - Math.sin(a + 0.6) * s);
      paint({ stroke: color, width, alpha: o.alpha });
    }
    return tip;
  };
  /** An SVG path in its own units, with 0,0 at x, y. */
  const path = (d, x, y, o = {}) =>
    at0(x, y, o, () => {
      const p = new Path2D(d);
      const s = { ...o, shadow: 0, alpha: 1 };
      if (o.p !== undefined && o.stroke) s.dash = [o.length ?? 1000, 1e5];
      if (s.dash && o.p !== undefined) {
        c.lineDashOffset = 0;
        s.dash = [(o.length ?? 1000) * clamp(o.p), 1e5];
      }
      paint(s, p);
    });
  /** x, y is the centre. */
  const icon = (name, x, y, size = 90, color = C.ink, o = {}) =>
    at0(x, y, o, () => {
      c.scale(size / 24, size / 24);
      c.translate(-12, -12);
      const p = new Path2D(ICONS[name] ?? ICONS.star);
      paint({ stroke: color, width: o.width ?? 2.4, ...(o.fill ? { fill: o.fill } : {}) }, p);
    });

  const wrapped = (str, size, font, max) => {
    setFont(size, font);
    const lines = [];
    for (const row of String(str).split("\n")) {
      let now = "";
      for (const w of row.split(/\s+/).filter(Boolean)) {
        const next = now ? `${now} ${w}` : w;
        if (now && c.measureText(next).width > max) {
          lines.push(now);
          now = w;
        } else now = next;
      }
      lines.push(now);
    }
    return { lines, widest: Math.max(0, ...lines.map((l) => c.measureText(l).width)) };
  };
  /** The largest size up to `size` at which the text fits, and its lines. */
  const fit = (str, size, font, max, height, leading) => {
    const key = [str, size, font, max, height, leading].join("|");
    let found = sizes.get(key);
    if (!found) {
      let s = size;
      let l = wrapped(str, s, font, max);
      while (s > 18 && (l.widest > max || l.lines.length * s * leading > height)) {
        s = Math.floor(s * 0.95);
        l = wrapped(str, s, font, max);
      }
      found = { size: s, lines: l.lines, w: l.widest, h: l.lines.length * s * leading };
      if (sizes.size > 400) sizes.clear();
      sizes.set(key, found);
    }
    return found;
  };
  /** Text around y, wrapped and shrunk to fit `max` by `height`. */
  const text = (str, x, y, o = {}) => {
    const { size = 90, color = C.ink, align = "center", font = "display", max = W - 120, height = H, leading = 1.04 } = o;
    const show = o.caps ? String(str).toLocaleUpperCase() : String(str);
    const f = fit(show, Math.round(size), font, max, height, leading);
    at0(x, y, o, () => {
      setFont(f.size, font);
      c.textAlign = align;
      c.textBaseline = "alphabetic";
      c.lineJoin = "round";
      f.lines.forEach((l, i) => {
        const base = -f.h / 2 + i * f.size * leading + f.size * leading * 0.5 + f.size * 0.33;
        if (o.stroke) {
          c.strokeStyle = o.stroke;
          c.lineWidth = o.width ?? f.size * 0.14;
          c.strokeText(l, 0, base);
        }
        c.save();
        shade(o);
        c.fillStyle = color;
        c.fillText(l, 0, base);
        c.restore();
      });
    });
    return f;
  };
  /** The spoken words, each landing as it is said. x, y is the centre of the box w by h. */
  const say = (t, o = {}) => {
    const { x = W / 2, y = H / 2, w = W - 140, h = H * 0.5, size = 190, color = C.ink, from = 0, to = WORDS.length, leading = 1.06, align = "center" } = o;
    const hi = o.hi === undefined ? C.accent : o.hi;
    const words = WORDS.slice(from, to).map((k) => ({ ...k, text: o.caps ? k.text.toLocaleUpperCase() : k.text }));
    if (!words.length) return;
    const f = fit(words.map((k) => k.text).join(" "), size, "display", w, h, leading);
    setFont(f.size, "display");
    const gap = c.measureText(" ").width;
    let now = -1;
    words.forEach((k, i) => {
      if (t >= k.start) now = i;
    });
    let n = 0;
    f.lines.forEach((l, r) => {
      const parts = l.split(" ").map(() => words[n++]);
      setFont(f.size, "display");
      const wide = parts.map((k) => c.measureText(k.text).width);
      const total = wide.reduce((a, b) => a + b, 0) + gap * (parts.length - 1);
      let px = align === "left" ? x - w / 2 : x - total / 2;
      const base = y - f.h / 2 + r * f.size * leading + f.size * leading * 0.5 + f.size * 0.33;
      parts.forEach((k, i) => {
        const early = k.start < 0.35 ? 1 : 0;
        const p = early || spring(t - k.start + 0.04, 26, 0.6);
        const lit = hi && words.indexOf(k) === now && t < k.end + 0.25;
        at0(px + wide[i] / 2, base - f.size * 0.33, { scale: lerp(0.7, 1, p), alpha: early || clamp((t - k.start + 0.04) * 12) }, () => {
          if (lit) {
            // Devanagari carries its vowel signs above the line and below it.
            const m = c.measureText(k.text);
            const up = Math.max(f.size * 0.48, m.actualBoundingBoxAscent - f.size * 0.33 + f.size * 0.08);
            const down = Math.max(f.size * 0.48, m.actualBoundingBoxDescent + f.size * 0.33 + f.size * 0.08);
            rect(-wide[i] / 2 - f.size * 0.12, -up, wide[i] + f.size * 0.24, up + down, { r: f.size * 0.16, fill: hi });
          }
          c.textAlign = "center";
          c.textBaseline = "alphabetic";
          if (o.stroke && !lit) {
            c.lineJoin = "round";
            c.strokeStyle = o.stroke;
            c.lineWidth = f.size * 0.14;
            c.strokeText(k.text, 0, f.size * 0.33);
          }
          c.fillStyle = lit ? (o.hiInk ?? C.onAccent) : color;
          c.fillText(k.text, 0, f.size * 0.33);
        });
        px += wide[i] + gap;
      });
    });
    return f;
  };

  /** Fills the whole stage. */
  const ground = (color = C.bg, o = {}) => {
    const { kind = "plain", with: mark = "rgba(255,255,255,.1)", t = 0, x = W / 2, y = H / 2 } = o;
    c.fillStyle = color;
    c.fillRect(0, 0, W, H);
    c.save();
    c.fillStyle = mark;
    c.strokeStyle = mark;
    if (kind === "rays") {
      const r = Math.hypot(W, H);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + t * 0.12;
        c.beginPath();
        c.moveTo(x, y);
        c.arc(x, y, r, a, a + Math.PI / 12);
        c.fill();
      }
    } else if (kind === "dots") {
      const g = 72;
      for (let i = -1; i < W / g + 1; i++)
        for (let k = -1; k < H / g + 1; k++) {
          c.beginPath();
          c.arc(i * g + ((t * 14) % g), k * g + ((t * 14) % g), 7, 0, 7);
          c.fill();
        }
    } else if (kind === "grid") {
      c.lineWidth = 2;
      const g = 90;
      for (let i = (t * 12) % g; i < W; i += g) line([[i, 0], [i, H]], { color: mark, width: 2 });
      for (let k = (t * 12) % g; k < H; k += g) line([[0, k], [W, k]], { color: mark, width: 2 });
    } else if (kind === "lines") {
      for (let k = 110; k < H; k += 90) line([[0, k], [W, k]], { color: mark, width: 3 });
    } else if (kind === "glow") {
      const gx = x + wave(t, 0.08, W * 0.2);
      const g = c.createRadialGradient(gx, y, 0, gx, y, Math.max(W, H) * 0.65);
      g.addColorStop(0, mark);
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    } else if (kind === "stripes") {
      c.rotate(-0.5);
      for (let i = -H; i < W + H; i += 160) c.fillRect(i + ((t * 30) % 160), -H, 80, H * 3);
    }
    c.restore();
  };

  /** One of the person's own pictures, clipped to a box. x, y is its top left corner. */
  const photo = (id, x, y, w, h, o = {}) => {
    const pic = pics[id];
    if (!pic) return false;
    const scale = (o.fit === "contain" ? Math.min : Math.max)(w / pic.width, h / pic.height) * (o.zoom ?? 1);
    const iw = pic.width * scale;
    const ih = pic.height * scale;
    if (o.fit === "contain") {
      x += Math.max(0, (w - iw) / 2);
      y += Math.max(0, (h - ih) / 2);
      w = Math.min(w, iw);
      h = Math.min(h, ih);
    }
    if (o.shadow) rect(x, y, w, h, { r: o.r ?? 0, fill: "#000", shadow: o.shadow });
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, o.r ?? 0);
    c.clip();
    c.imageSmoothingQuality = "high";
    c.drawImage(pic, x + (w - iw) * (o.fx ?? 0.5), y + (h - ih) * (o.fy ?? 0.5), iw, ih);
    if (stage.shown) {
      const m = c.getTransform();
      stage.shown.push({ id, wide: (Math.hypot(m.a, m.b) * iw * stage.w) / c.canvas.width });
    }
    c.restore();
    return true;
  };

  /** A phone centred on x, y. `screen(w, h)` draws inside it, where w is always 390. */
  const phone = (x, y, w, screen, o = {}) =>
    at0(x, y, o, () => {
      const h = w * 2.05;
      const b = w * 0.035;
      rect(-w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b, { r: w * 0.17, fill: o.body ?? "#111317", shadow: 60 });
      c.save();
      c.beginPath();
      c.roundRect(-w / 2, -h / 2, w, h, w * 0.14);
      c.clip();
      c.translate(-w / 2, -h / 2);
      const k = w / 390;
      c.scale(k, k);
      rect(0, 0, 390, h / k, { fill: o.screen ?? "#fff" });
      screen(390, h / k);
      rect(135, 12, 120, 32, { r: 16, fill: "#111317" });
      c.restore();
    });
  /** A browser window with its top left corner at x, y. `page(w, h)` draws below the address bar. */
  const browser = (x, y, w, h, url, page, o = {}) => {
    rect(x, y, w, h, { r: 28, fill: "#fff", shadow: 50 });
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, 28);
    c.clip();
    c.translate(x, y);
    rect(0, 0, w, 78, { fill: o.bar ?? "#E9EAEE" });
    ["#FF5F57", "#FEBC2E", "#28C840"].forEach((f, i) => circle(40 + i * 34, 39, 11, { fill: f }));
    rect(150, 18, w - 190, 42, { r: 21, fill: "#fff" });
    text(url, 175, 39, { size: 26, font: "body", align: "left", color: "#555", max: w - 250 });
    c.translate(0, 78);
    page(w, h - 78);
    c.restore();
  };
  /** Chat bubbles that arrive one after another. Each is { text, at, me }. x, y is the top left of the thread. */
  const chat = (t, list, x, y, w, o = {}) => {
    const size = o.size ?? 46;
    let py = y;
    for (const m of list) {
      const f = fit(m.text, size, "body", w * 0.72, H, 1.25);
      const bw = f.w + size * 1.3;
      const bh = f.h + size * 0.9;
      const p = spring(t - (m.at ?? 0), 20, 0.62);
      if (p > 0) {
        const bx = m.me ? x + w - bw : x;
        at0(m.me ? bx + bw : bx, py + bh, { scale: p, alpha: clamp(p * 2) }, () => {
          const left = m.me ? -bw : 0;
          rect(left, -bh, bw, bh, { r: size * 0.7, fill: m.me ? (o.mine ?? C.accent) : (o.theirs ?? "#fff"), shadow: 16 });
          text(m.text, left + size * 0.65, -bh / 2, { size: f.size, font: "body", align: "left", leading: 1.25, max: w * 0.72, color: m.me ? (o.mineInk ?? C.onAccent) : (o.theirsInk ?? "#15181C") });
        });
      }
      py += bh + size * 0.4;
    }
    return py;
  };
  const number = (n, digits = 0) => Number(n).toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  /** Bars growing from the bottom of a box. items: { label, value, color }. */
  const bars = (items, x, y, w, h, o = {}) => {
    const most = Math.max(1e-9, ...items.map((i) => i.value));
    const gap = o.gap ?? w * 0.05;
    const bw = (w - gap * (items.length - 1)) / items.length;
    items.forEach((it, i) => {
      const p = typeof o.p === "function" ? o.p(i) : out(clamp((o.p ?? 1) * 1.6 - i * 0.12));
      const full = h - 150;
      const bh = Math.max(6, (it.value / most) * full * p);
      const bx = x + i * (bw + gap);
      rect(bx, y + h - 70 - bh, bw, bh, { r: 18, fill: it.color ?? (i === items.length - 1 ? C.accent : C.alt) });
      if (it.label) text(it.label, bx + bw / 2, y + h - 30, { size: 42, font: "body", max: bw + gap * 0.8, height: 60, color: o.color ?? C.ink });
      if (o.values !== false) text(`${o.prefix ?? ""}${number(it.value * p, o.digits)}${o.suffix ?? ""}`, bx + bw / 2, y + h - 70 - bh - 42, { size: 64, max: bw + gap, color: o.color ?? C.ink, alpha: clamp(p * 3) });
    });
  };
  const ring = (x, y, r, p, o = {}) => {
    const width = o.width ?? r * 0.22;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    paint({ stroke: o.track ?? "rgba(127,127,127,.25)", width });
    if (p <= 0) return;
    c.beginPath();
    c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(p));
    paint({ stroke: o.color ?? C.accent, width });
  };
  /** Pieces flying out from a point, `t` seconds after it burst. */
  const burst = (x, y, t, o = {}) => {
    const { n = 26, spread = 620, colors = [C.accent, C.pop, C.alt], life = 1.1, size = 20 } = o;
    if (t < 0 || t > life) return;
    for (let i = 0; i < n; i++) {
      const a = rnd(i + 1) * Math.PI * 2;
      const d = spread * (0.35 + 0.65 * rnd(i + 50)) * out(t / life);
      at0(x + Math.cos(a) * d, y + Math.sin(a) * d + 420 * t * t, { rotate: a + t * 9 * (rnd(i) - 0.5), alpha: 1 - (t / life) ** 3 }, () =>
        i % 3 ? rect(-size / 2, -size / 4, size, size / 2, { r: 4, fill: colors[i % colors.length] }) : circle(0, 0, size * 0.4, { fill: colors[i % colors.length] }),
      );
    }
  };
  /** Run `fn` with everything shaken for a moment after `hit`. */
  const shake = (t, hit, fn, amount = 26) => {
    const k = t < hit ? 0 : amount * Math.exp(-(t - hit) * 9);
    c.save();
    c.translate(wave(t, 11, k), wave(t + 0.3, 9, k));
    fn();
    c.restore();
  };
  const flash = (t, hit, color = "#fff") => {
    const p = t < hit ? 0 : 1 - (t - hit) / 0.13;
    if (p <= 0) return;
    c.save();
    // Light is added; painted over, a colour only makes the picture muddy.
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = clamp(p) * 0.35;
    c.fillStyle = color;
    c.fillRect(0, 0, W, H);
    c.restore();
  };
  /** Zoom the whole picture around a point, for pushes and whips. */
  const camera = (o, fn) => {
    const { zoom = 1, rotate = 0 } = o;
    // 0,0 is written to mean "stay where you are", never to look at the corner.
    const still = !o.x && !o.y;
    const [x, y] = still ? [W / 2, H / 2] : [o.x ?? W / 2, o.y ?? H / 2];
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(zoom, zoom);
    c.rotate(rotate);
    c.translate(-x, -y);
    fn();
    c.restore();
  };
  const cursor = (x, y, press = 0, size = 90) =>
    at0(x, y, { scale: (size / 24) * (1 - 0.15 * clamp(press)) }, () => {
      const p = new Path2D("M4 2v17l4.6-4.3 2.9 6.6 3-1.3-2.9-6.5H18z");
      paint({ fill: "#fff", stroke: "#111", width: 1.6, shadow: 8 }, p);
    });

  const SKIN = ["#F6CFB0", "#E3A983", "#C68557", "#9A5F38", "#6B3E22"];
  /** A flat character from the waist up. x is the middle, y the bottom edge, h the height. */
  const person = (x, y, h, o = {}) =>
    at0(x, y, { rotate: o.rotate ?? 0, scale: h / 300, sx: o.flip ? -1 : 1, alpha: o.alpha ?? 1 }, () => {
      const { mood = "calm", hair = "short", arms = "down", t = 0 } = o;
      const skin = typeof o.skin === "string" ? o.skin : SKIN[clamp(o.skin ?? 2, 0, 4)];
      const top = o.top ?? C.pop;
      const dark = o.hairColor ?? "#1D1715";
      const talk = clamp(o.talk ?? 0);
      const look = clamp(o.look ?? 0, -1, 1) * 5;
      const bob = -talk * 4 + wave(t, 0.35, 1.5);
      const limb = (points, color = top) => {
        line(points, { color, width: 34, curve: true });
        const [hx, hy] = points[points.length - 1];
        circle(hx, hy, 17, { fill: skin });
      };
      // Behind the head.
      if (hair === "long") path("M-62 -215C-78 -120 -70 -70 -74 -40L74 -40C70 -70 78 -120 62 -215C50 -290 -50 -290 -62 -215Z", 0, bob, { fill: dark });
      if (hair === "bun") circle(0, -288 + bob, 26, { fill: dark });
      if (hair === "curly") for (let i = 0; i < 9; i++) circle(Math.cos(Math.PI + (i / 8) * Math.PI) * 58, -212 + Math.sin(Math.PI + (i / 8) * Math.PI) * 56 + bob, 27, { fill: dark });
      if (hair === "scarf") path("M-68 -205C-84 -130 -80 -90 -92 -60L92 -60C80 -90 84 -130 68 -205C58 -286 -58 -286 -68 -205Z", 0, bob, { fill: o.hairColor ?? C.accent });
      // Body.
      path("M-105 0C-108 -70 -88 -104 -34 -114L34 -114C88 -104 108 -70 105 0Z", 0, 0, { fill: top });
      path("M-22 -150H22V-112C10 -98 -10 -98 -22 -112Z", 0, bob * 0.5, { fill: skin });
      rect(-22, -146 + bob * 0.5, 44, 14, { fill: "rgba(0,0,0,.16)" });
      const s = wave(t, 0.7, 4);
      if (arms === "up") {
        limb([[-88, -74], [-128, -120], [-122, -196 + s]]);
        limb([[88, -74], [128, -120], [122, -196 - s]]);
      } else if (arms === "point") {
        limb([[-88, -70], [-112, -30], [-104, 10]]);
        limb([[88, -74], [128, -96], [172, -118 + s]]);
      } else if (arms === "shrug") {
        limb([[-88, -70], [-128, -44], [-150, -92 + s]]);
        limb([[88, -70], [128, -44], [150, -92 - s]]);
      } else if (arms === "phone") {
        limb([[-88, -70], [-112, -30], [-104, 10]]);
        limb([[88, -70], [112, -24], [62, -52 + s]]);
        rect(42, -96 + s, 32, 56, { r: 7, fill: "#111317" });
      } else if (arms === "cross") {
        limb([[-88, -70], [-100, -22], [40, -34]]);
        limb([[88, -70], [100, -14], [-40, -20]]);
      } else {
        limb([[-88, -70], [-112, -30], [-104, 10]]);
        limb([[88, -70], [112, -30], [104, 10]]);
      }
      // Head.
      c.save();
      c.translate(0, bob);
      circle(-56, -196, 12, { fill: skin });
      circle(56, -196, 12, { fill: skin });
      path("M-56 -210C-56 -280 56 -280 56 -210V-186C56 -120 -56 -120 -56 -186Z", 0, 0, { fill: skin });
      if (hair === "short") path("M-60 -204C-66 -290 66 -290 60 -204C52 -232 34 -238 8 -238C-22 -238 -48 -236 -60 -204Z", 0, 0, { fill: dark });
      if (hair === "long" || hair === "bun") path("M-60 -196C-66 -286 66 -286 60 -196C54 -226 30 -244 -4 -246C-34 -240 -54 -226 -60 -196Z", 0, 0, { fill: dark });
      if (hair === "curly") for (let i = 0; i < 6; i++) circle(-46 + i * 18, -246 + Math.abs(i - 2.5) * 4, 17, { fill: dark });
      if (hair === "cap") {
        path("M-60 -216C-60 -290 60 -290 60 -216Z", 0, 0, { fill: o.hairColor ?? C.accent });
        rect(-12, -226, 104, 14, { r: 7, fill: o.hairColor ?? C.accent });
      }
      if (hair === "scarf") path("M-60 -190C-66 -286 66 -286 60 -190C50 -238 -50 -238 -60 -190Z", 0, 0, { fill: o.hairColor ?? C.accent });
      if (o.beard) path("M-55 -190C-52 -120 52 -120 55 -190C40 -164 26 -168 0 -168C-26 -168 -40 -164 -55 -190Z", 0, 0, { fill: dark });
      const blink = (t + rnd(Math.round(x))) % 3.1 < 0.11;
      const wide = mood === "shock" ? 1.5 : 1;
      for (const side of [-1, 1]) {
        const ex = side * 23 + look;
        if (blink || mood === "happy") line([[ex - 9, -196], [ex, mood === "happy" ? -204 : -196], [ex + 9, -196]], { color: "#17120F", width: 5, curve: true });
        else {
          if (mood === "shock") circle(ex, -198, 13, { fill: "#fff" });
          circle(ex, -198, 6 * wide, { fill: "#17120F" });
        }
        const [inner, outer] = { angry: [-212, -222], sad: [-224, -214], shock: [-232, -232], smug: side > 0 ? [-226, -230] : [-214, -214], think: side > 0 ? [-226, -228] : [-216, -214] }[mood] ?? [-219, -219];
        line([[side * 12 + look, inner], [side * 35 + look, outer]], { color: dark, width: 6 });
      }
      if (o.glasses) for (const side of [-1, 1]) circle(side * 23 + look, -198, 18, { stroke: "#17120F", width: 4 });
      line([[look, -192], [look + 5, -178], [look - 2, -177]], { color: "rgba(0,0,0,.28)", width: 4, curve: true });
      const mx = look;
      if (talk > 0.12 || mood === "shock") {
        c.beginPath();
        c.ellipse(mx, -157, 13 + talk * 5, 4 + (mood === "shock" ? 10 : talk * 13), 0, 0, 7);
        paint({ fill: "#5A1A1A" });
      } else {
        const bend = { happy: 12, calm: 5, smug: 6, sad: -8, angry: -6, think: 0 }[mood] ?? 4;
        line([[mx - 16, -158], [mx, -158 + bend], [mx + 16, -158 - (mood === "smug" ? 6 : 0)]], { color: "#5A1A1A", width: 6, curve: true });
      }
      c.restore();
    });

  return {
    c, W, H, D, WORDS, C, SAFE, PICS: Object.keys(pics),
    clamp, lerp, prog, out, inOut, spring, wave, rnd, at, loud, number,
    group: at0, rect, circle, line, path, icon, text, say, ground, photo, phone, browser, chat, bars, ring, burst, shake, flash, camera, cursor, person,
  };
}

const scenes = new Map();

function compile(code, kit) {
  const names = Object.keys(kit);
  // The inner function lets a scene name its own things W or text without clashing.
  const make = new Function(...names, `"use strict"; return (() => {\n${code}\n;return draw;\n})();`);
  const draw = make(...names.map((n) => kit[n]));
  if (typeof draw !== "function") throw new Error("the scene does not define draw(t)");
  return draw;
}

/** Measures every piece of lettering as it is drawn, in stage units. */
function watchText(c, stage) {
  const seen = [];
  const draw = c.fillText;
  c.fillText = function (str, x, y, ...rest) {
    draw.call(c, str, x, y, ...rest);
    const text = String(str).trim();
    const m = c.measureText(text);
    const t = c.getTransform();
    const s = c.canvas.width / stage.w;
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, k]) => {
      const px = x + (i < 0 ? -m.actualBoundingBoxLeft : m.actualBoundingBoxRight);
      const py = y + (k < 0 ? -m.actualBoundingBoxAscent : m.actualBoundingBoxDescent);
      return [(t.a * px + t.c * py + t.e) / s, (t.b * px + t.d * py + t.f) / s];
    });
    const [xs, ys] = [corners.map((p) => p[0]), corners.map((p) => p[1])];
    const box = { text, l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
    if (text && c.globalAlpha > 0.5 && box.b - box.t > 12) seen.push(box);
  };
  return () => {
    delete c.fillText;
    return seen;
  };
}

/** Lettering that runs off the stage or into other lettering, in words for the model that wrote it. */
function faults(seen, stage) {
  const found = [];
  const { band } = stage;
  const name = (b) => `"${b.text.slice(0, 40)}"`;
  const area = (b) => (b.r - b.l) * (b.b - b.t);
  seen.forEach((a, i) => {
    const inside = Math.max(0, Math.min(a.r, stage.w) - Math.max(a.l, 0)) * Math.max(0, Math.min(a.b, stage.h) - Math.max(a.t, 0));
    if (inside < area(a) * 0.94) found.push(`${name(a)} is cut off by the edge`);
    // Half of it under the captions is hidden; a graze is not.
    else if (band && Math.min(a.b, band.y + band.h) - Math.max(a.t, band.y) > (a.b - a.t) * 0.5) found.push(`${name(a)} is under the captions`);
    for (const b of seen.slice(i + 1)) {
      if (a.text === b.text) continue;
      const shared = Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
      if (shared > Math.min(area(a), area(b)) * 0.12) found.push(`${name(a)} runs into ${name(b)}`);
    }
  });
  for (const p of stage.shown ?? []) if (p.wide < 640) found.push(`${p.id} is only ${Math.round(p.wide)} wide, too small to read`);
  return found.slice(0, 6);
}

/** Whether a picture that should fill the stage leaves a corner or an edge empty. */
function isBare(image) {
  const small = new OffscreenCanvas(9, 16);
  const c = small.getContext("2d");
  c.drawImage(image, 0, 0, 9, 16);
  const { data } = c.getImageData(0, 0, 9, 16);
  return [0, 4, 8, 63, 71, 135, 139, 143].some((i) => data[i * 4 + 3] < 200);
}

function render(id, frame, scale) {
  const scene = scenes.get(id);
  if (!scene) throw new Error("no such scene");
  const { canvas, c, stage, draw } = scene;
  const w = Math.round(stage.w * scale);
  const h = Math.round(stage.h * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  // Newer than some browsers that can do all the rest; setting the size does the same.
  if (c.reset) c.reset();
  else canvas.width = w;
  c.setTransform(w / stage.w, 0, 0, h / stage.h, 0, 0);
  seed = 1 + frame * 7919;
  draw(Math.min(frame / 30, stage.seconds));
  return canvas.transferToImageBitmap();
}

function open(port) {
  port.onmessage = async ({ data: m }) => {
    try {
      if (m.do === "fonts") {
        await Promise.all(
          m.fonts.map(async (f) => {
            const font = new FontFace(f.family, f.data, { weight: f.weight, unicodeRange: f.range });
            self.fonts.add(await font.load());
          }),
        );
        port.postMessage({ n: m.n });
      } else if (m.do === "load") {
        const canvas = new OffscreenCanvas(8, 8);
        const c = canvas.getContext("2d");
        scenes.set(m.id, { canvas, c, stage: m.stage, draw: compile(m.code, makeKit(c, m.stage)) });
        port.postMessage({ n: m.n });
      } else if (m.do === "frame") {
        const scene = m.check && scenes.get(m.id);
        const stop = scene && watchText(scene.c, scene.stage);
        if (scene) scene.stage.shown = [];
        let seen = [];
        let bare = false;
        let image;
        try {
          image = render(m.id, m.frame, m.scale);
          bare = !!scene && scene.stage.solid && isBare(image);
        } finally {
          if (stop) seen = stop();
        }
        const found = scene ? faults(seen, scene.stage) : [];
        if (bare) found.unshift("the ground does not reach every edge of the stage, so part of the picture is black");
        if (scene) delete scene.stage.shown;
        port.postMessage({ n: m.n, image, faults: found }, [image]);
      } else if (m.do === "drop") scenes.delete(m.id);
    } catch (e) {
      port.postMessage({ n: m.n, error: e instanceof Error ? `${e.name}: ${e.message}${where(e)}` : String(e) });
    }
  };
}

/** Which line of the scene's own code went wrong. */
function where(e) {
  const at = /<anonymous>:(\d+):\d+\)?$/m.exec(e.stack ?? "") ?? /Function:(\d+):\d+/.exec(e.stack ?? "");
  return at ? ` (line ${Math.max(1, Number(at[1]) - 3)})` : "";
}

if (typeof self !== "undefined" && "OffscreenCanvas" in self && !("document" in self)) self.onmessage = (e) => open(e.ports[0]);
