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

/* Materials: paper, print and film. Each piece is made once and kept, since a scene draws it thirty times a second. */
const sheets = new Map();
let kept = 0;
const ROOM = 24e6;
function sheet(key, w, h, make) {
  let s = sheets.get(key);
  if (s) sheets.delete(key);
  else {
    s = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
    make(s.getContext("2d"), s.width, s.height);
    kept += s.width * s.height;
  }
  // Most recently used last.
  sheets.set(key, s);
  for (const [old, o] of sheets) {
    if (kept <= ROOM || old === key) break;
    kept -= o.width * o.height;
    sheets.delete(old);
  }
  return s;
}
/** Fixed random numbers that depend on nothing but the seed. */
const dice = (n) => () => {
  n = (n + 0x6d2b79f5) | 0;
  let x = Math.imul(n ^ (n >>> 15), 1 | n);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};
const parts = (hex) => (/^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : [200, 200, 200]);
const isPale = (hex) => {
  const [r, g, b] = parts(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 140;
};
/** Lettering that can be read on a colour. */
const inkOn = (hex) => (isPale(hex) ? "#14120F" : "#FBF8F1");
const speckle = () =>
  sheet("speckle", 256, 256, (c) => {
    const roll = dice(5);
    const image = c.createImageData(256, 256);
    for (let i = 0; i < image.data.length; i += 4) {
      image.data[i] = image.data[i + 1] = image.data[i + 2] = roll() > 0.5 ? 255 : 0;
      image.data[i + 3] = roll() * 70;
    }
    c.putImageData(image, 0, 0);
  });
function dust(c, x, y, w, h, alpha) {
  c.save();
  c.globalAlpha *= alpha;
  c.fillStyle = c.createPattern(speckle(), "repeat");
  c.fillRect(x, y, w, h);
  c.restore();
}
/** Fibres, soft creases and dust on a colour, from 0,0. */
function fibres(c, w, h, color, seed) {
  const roll = dice(seed);
  const pale = isPale(color);
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) {
    const [x, y, a] = [roll() * w, roll() * h, roll() * Math.PI];
    const r = (0.15 + roll() * 0.3) * Math.max(w, h);
    const g = c.createLinearGradient(x - Math.cos(a) * r, y - Math.sin(a) * r, x + Math.cos(a) * r, y + Math.sin(a) * r);
    const dark = `rgba(0,0,0,${pale ? 0.022 : 0.09})`;
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.49, dark);
    g.addColorStop(0.51, `rgba(255,255,255,${pale ? 0.16 : 0.03})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  }
  c.lineCap = "round";
  const n = Math.min(1500, (w * h) / 1500);
  for (let i = 0; i < n; i++) {
    const [x, y, long] = [roll() * w, roll() * h, 40 + roll() * 260];
    c.strokeStyle = roll() > 0.5 ? `rgba(255,255,255,${(pale ? 0.34 : 0.05) * roll()})` : `rgba(0,0,0,${(pale ? 0.045 : 0.18) * roll()})`;
    c.lineWidth = 1 + roll() * 3;
    c.beginPath();
    c.moveTo(x - long / 2, y);
    c.quadraticCurveTo(x, y + (roll() - 0.5) * 14, x + long / 2, y + (roll() - 0.5) * 8);
    c.stroke();
  }
  dust(c, 0, 0, w, h, pale ? 0.32 : 0.4);
}
/** The outline of something torn by hand, `out` wider than w by h, around 0,0. */
function ripped(w, h, seed, rough, out, own) {
  const slow = dice(seed);
  const quick = dice(seed + own);
  const coarse = Array.from({ length: 64 }, slow);
  const long = 2 * (w + h);
  const n = Math.max(24, Math.round(long / 11));
  const path = new Path2D();
  // Two sizes of tear: where the hand went, and what the fibres did.
  const tear = (at, wide) => {
    const k = (at / wide) % 64;
    const i = Math.floor(k);
    const u = k - i;
    return lerp(coarse[i], coarse[(i + 1) % 64], u * u * (3 - 2 * u)) - 0.5;
  };
  for (let i = 0; i < n; i++) {
    const d = (i / n) * long;
    const [x, y, nx, ny] = d < w ? [d, 0, 0, -1] : d < w + h ? [w, d - w, 1, 0] : d < 2 * w + h ? [2 * w + h - d, h, 0, 1] : [0, long - d, -1, 0];
    const by = out + tear(d, 105) * rough * 2 + tear(d + 900, 31) * rough + (quick() - 0.5) * (own ? 13 : 6);
    path.lineTo(x - w / 2 + nx * by, y - h / 2 + ny * by);
  }
  path.closePath();
  return path;
}
const ids = new WeakMap();
let named = 0;
const idOf = (pic) => {
  if (!ids.has(pic)) ids.set(pic, ++named);
  return ids.get(pic);
};
/** A picture as it comes off a press: mono is black and white with a printed dot, duo in two colours, warm an old print. */
function printed(pic, tone, dark, light) {
  if (!tone || tone === "none") return pic;
  const k = Math.min(1, 1100 / Math.max(pic.width, pic.height));
  return sheet(["print", idOf(pic), tone, dark, light].join("|"), pic.width * k, pic.height * k, (c, w, h) => {
    c.drawImage(pic, 0, 0, w, h);
    const image = c.getImageData(0, 0, w, h);
    const { data } = image;
    const count = new Array(256).fill(0);
    let all = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      count[Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])]++;
      all++;
    }
    const level = (share) => {
      let n = 0;
      for (let v = 0; v < 256; v++) if ((n += count[v]) >= all * share) return v;
      return 255;
    };
    const [low, high] = [level(0.02), Math.max(level(0.02) + 30, level(0.98))];
    const [a, b] = tone === "duo" ? [parts(dark), parts(light)] : tone === "warm" ? [[38, 28, 22], [244, 230, 205]] : [[16, 15, 15], [250, 248, 243]];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let v = clamp((0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] - low) / (high - low));
        v = lerp(v, v * v * (3 - 2 * v), 0.6);
        if (tone !== "warm") {
          const dot = (Math.cos((x + y) * 0.95) + Math.cos((x - y) * 0.95)) / 4 + 0.5;
          v = lerp(v, clamp((v - dot) * 2.6 + 0.5), tone === "duo" ? 0.45 : 0.32);
        }
        for (let n = 0; n < 3; n++) data[i + n] = lerp(a[n], b[n], v);
      }
    c.putImageData(image, 0, 0);
  });
}
/** Nothing around the thing in it: its corners are see-through. */
function isCut(pic) {
  return (
    sheet(`cut|${idOf(pic)}`, 8, 8, (c) => {
      c.drawImage(pic, 0, 0, 8, 8);
      const { data } = c.getImageData(0, 0, 8, 8);
      let clear = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] < 60) clear++;
      c.canvas.clear = clear > 5;
    }).clear === true
  );
}

function makeKit(c, stage) {
  const { w: W, h: H, seconds: D, words: WORDS, levels, colours: C, type, pics, safe: SAFE, locale, sources: SOURCES = [] } = stage;
  const face = FACES[type] ?? FACES.condensed;
  const sizes = new Map();
  const setFont = (size, font) => {
    if (font === "poster") c.font = `400 ${size}px Anton, Khand, "Barlow Condensed", sans-serif`;
    else if (font === "accent") c.font = `800 ${size}px "Playfair Italic", "Rozha One", serif`;
    else c.font = font === "body" ? `600 ${size}px "DM Sans", Khand, sans-serif` : `${face.weight} ${size}px ${face.display}, "DM Sans", sans-serif`;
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
    // While the scene is whipped away its ground stays where it is, so it is painted apart from the rest.
    if (stage.under) {
      const at = c.getTransform();
      return void stage.under.push(() => {
        c.save();
        c.setTransform(at);
        ground(color, o);
        c.restore();
      });
    }
    const { kind = "plain", with: mark = "rgba(255,255,255,.1)", t = 0, x = W / 2, y = H / 2 } = o;
    if (kind === "paper") {
      const grid = o.grid === false ? "" : o.with ?? (isPale(color) ? "rgba(214,164,60,.3)" : "rgba(255,255,255,.07)");
      const paper = sheet(["paper", W, H, color, grid].join("|"), W, H, (s) => {
        fibres(s, W, H, color, 11);
        if (!grid) return;
        const roll = dice(3);
        s.strokeStyle = grid;
        for (let i = 40; i < W + H; i += 236) {
          s.lineWidth = 2 + roll() * 2;
          for (const across of [true, false]) {
            s.beginPath();
            for (let k = 0; k <= 12; k++) {
              const [along, off] = [(k / 12) * (across ? W : H), i + (roll() - 0.5) * 7];
              s.lineTo(across ? along : off, across ? off / 2 : along);
            }
            s.stroke();
          }
        }
      });
      c.drawImage(paper, 0, 0);
      return;
    }
    if (kind === "photo" && pics[o.pic]) {
      // Out of focus by shrinking and enlarging: filters do not exist in every Safari.
      const pic = pics[o.pic];
      const soft = sheet(["soft", W, H, idOf(pic)].join("|"), W / 6, H / 6, (s, w, h) => {
        const small = new OffscreenCanvas(14, Math.round((14 * H) / W));
        const x = small.getContext("2d");
        const k = Math.max(small.width / pic.width, small.height / pic.height);
        x.imageSmoothingQuality = "high";
        x.drawImage(pic, (small.width - pic.width * k) / 2, (small.height - pic.height * k) / 2, pic.width * k, pic.height * k);
        s.imageSmoothingQuality = "high";
        // In two goes, or the few pixels it is made of show as a grid.
        const middle = new OffscreenCanvas(small.width * 4, small.height * 4);
        const m = middle.getContext("2d");
        m.imageSmoothingQuality = "high";
        m.drawImage(small, 0, 0, middle.width, middle.height);
        for (const [dx, dy] of [[0, 0], [2, 2], [-2, 2], [2, -2], [-2, -2]]) {
          s.globalAlpha = dx || dy ? 0.4 : 1;
          s.drawImage(middle, (dx * w) / middle.width, (dy * h) / middle.height, w, h);
        }
      });
      const zoom = 1.08 + t * 0.012;
      c.imageSmoothingQuality = "high";
      c.drawImage(soft, (W - W * zoom) / 2, (H - H * zoom) / 2, W * zoom, H * zoom);
      c.fillStyle = `rgba(9,10,12,${o.dark ?? 0.55})`;
      c.fillRect(0, 0, W, H);
      return;
    }
    c.fillStyle = color;
    c.fillRect(0, 0, W, H);
    if (kind === "film") return grain(t, 0.5);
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

  /** A picture, or something drawn, in a card around x, y. */
  const card = (id, x, y, w, h, o = {}) => {
    const draws = typeof id === "function";
    if (!draws && !pics[id]) return false;
    const { r = 30, edge = 0 } = o;
    at0(x, y, o, () => {
      rect(-w / 2 - edge, -h / 2 - edge, w + 2 * edge, h + 2 * edge, { r: r ? r + edge : 0, fill: o.edgeColor ?? "#FFFFFF", shadow: 50 });
      if (draws) {
        c.save();
        c.beginPath();
        c.roundRect(-w / 2, -h / 2, w, h, r);
        c.clip();
        c.translate(-w / 2, -h / 2);
        id(w, h);
        c.restore();
      } else photo(id, -w / 2, -h / 2, w, h, { r, zoom: o.zoom, fx: o.fx, fy: o.fy ?? 0.4 });
      if (!o.label) return;
      const size = Math.max(36, Math.min(52, w * 0.07));
      const f = fit(o.label, size, "body", w - 90, size * 1.3, 1);
      rect(-w / 2 + 22, h / 2 - 22 - f.size * 1.6, f.w + f.size * 0.9, f.size * 1.6, { r: Math.min(r, 14), fill: "rgba(12,13,15,.88)" });
      text(o.label, -w / 2 + 22 + f.size * 0.45, h / 2 - 22 - f.size * 0.8, { size: f.size, font: "body", align: "left", color: "#FFFFFF", max: w - 90, height: size * 1.3 });
    });
    return true;
  };
  /** The headline of a page the script stands on, by its number in SOURCES, or words of the line, as a card around x, y. */
  const receipt = (t, what, x, y, w, o = {}) => {
    const page = typeof what === "number" ? SOURCES[what] : { title: String(what ?? "") };
    if (!page?.title) return false;
    const { size = 74, dark = false, when = 0 } = o;
    const pad = w * 0.055;
    const head = page.site ? 62 : 0;
    const f = fit(page.title, size, "body", w - 2 * pad, o.height ?? size * 5.2, 1.18);
    const h = 2 * pad + head + f.h;
    const all = page.title.split(/\s+/).map(plain);
    const lit = new Set();
    for (const phrase of [].concat(o.hi ?? [])) {
      const want = String(phrase).split(/\s+/).map(plain).filter(Boolean);
      for (let i = 0; want.length && i + want.length <= all.length; i++) if (want.every((k, n) => all[i + n] === k)) want.forEach((_, n) => lit.add(i + n));
    }
    at0(x, y, o, () => {
      rect(-w / 2, -h / 2, w, h, { r: 28, fill: dark ? "#16181C" : "#FFFFFF", shadow: 50 });
      if (page.site) {
        rect(-w / 2 + pad, -h / 2 + pad + 2, 12, 34, { fill: C.accent });
        text(page.site, -w / 2 + pad + 28, -h / 2 + pad + 19, { size: 36, font: "body", align: "left", color: dark ? "#A6ACB5" : "#5B616B", max: w - 2 * pad - 28, height: 44 });
      }
      setFont(f.size, "body");
      c.textAlign = "left";
      c.textBaseline = "alphabetic";
      const gap = c.measureText(" ").width;
      let n = 0;
      let done = 0;
      // The marker runs on from line to line at one speed, as a hand would.
      const swept = prog(t, when, when + 0.18 + lit.size * 0.14) * Math.max(1, lit.size);
      f.lines.forEach((l, r) => {
        let px = -w / 2 + pad;
        const base = -h / 2 + pad + head + r * f.size * 1.18 + f.size * 0.92;
        l.split(" ").forEach((word, i, row) => {
          const wide = c.measureText(word).width;
          const on = lit.has(n);
          const p = on ? clamp(swept - done++) : 0;
          if (p > 0) {
            const more = lit.has(n + 1) && i < row.length - 1 ? gap : f.size * 0.1;
            rect(px - f.size * 0.1, base - f.size * 0.86, (wide + f.size * 0.1 + more) * p, f.size * 1.12, { fill: C.accent });
          }
          setFont(f.size, "body");
          c.textAlign = "left";
          c.textBaseline = "alphabetic";
          c.fillStyle = p > 0.5 ? inkOn(C.accent) : dark ? "#FFFFFF" : "#14161A";
          c.fillText(word, px, base);
          px += wide + gap;
          n++;
        });
      });
    });
    return { w, h, size: f.size };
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

  /** Time in the steps of something moved by hand, 12 to the second. */
  const step = (t, fps = 12) => Math.floor(t * fps + 1e-6) / fps;
  /** Moving dust and dark corners over everything drawn so far. */
  const grain = (t, amount = 0.35) => {
    const n = Math.floor(t * 12);
    c.save();
    c.translate(-rnd(n) * 256, -rnd(n + 7) * 256);
    c.scale(2, 2);
    dust(c, 0, 0, W / 2 + 128, H / 2 + 128, amount);
    c.restore();
    const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.hypot(W, H) * 0.56);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${clamp(amount)})`);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  };
  /** Something laid down by hand at a moment: it slides in with weight, settles, and then barely moves. */
  const land = (t, when, x, y, fn, o = {}) => {
    const { from = "below", rotate = 0, far = 300, drift = 1 } = o;
    const since = when <= 0 ? 9 : t - when;
    if (since <= 0) return;
    const p = spring(since, 16, 0.7);
    const gone = o.until === undefined ? 0 : prog(t, o.until, o.until + 0.2) ** 2;
    if (gone >= 1) return;
    const [dx, dy] = { below: [0, 1], above: [0, -1], left: [-1, 0], right: [1, 0] }[from] ?? [0, 0];
    const side = rnd(Math.round(x + y)) > 0.5 ? 1 : -1;
    const slow = step(t);
    at0(
      x + dx * far * (1 - p) + wave(slow, 0.13, 3 * drift),
      y + dy * far * (1 - p) + wave(slow + x, 0.11, 3 * drift) - gone * H,
      { rotate: rotate + side * 0.14 * (1 - p) + wave(slow + y, 0.12, 0.006 * drift), scale: from === "close" ? lerp(1.45, 1, p) : 1, alpha: clamp(since * 16) },
      fn,
    );
  };
  /** A torn piece of paper around x, y: coloured, with a printed dot, or with one of the pictures on it. */
  const torn = (x, y, w, h, o = {}) => {
    const { fill = C.accent, seed = 1, rough = 20, dots = true, lip = 13, tone = "mono" } = o;
    const pic = o.pic ? pics[o.pic] : null;
    const [tw, th] = [Math.max(40, Math.round(w / 8) * 8), Math.max(40, Math.round(h / 8) * 8)];
    const pad = 70 + rough * 2;
    const piece = sheet(["torn", tw, th, fill, seed, rough, dots, lip, o.grid ?? "", pic ? idOf(pic) + tone : ""].join("|"), tw + 2 * pad, th + 2 * pad, (s, sw, sh) => {
      s.translate(sw / 2, sh / 2);
      s.shadowColor = "rgba(0,0,0,.34)";
      s.shadowBlur = 26;
      s.shadowOffsetY = 13;
      s.fillStyle = "#F7F5F0";
      s.fill(ripped(tw, th, seed, rough, lip, 40));
      s.shadowColor = "transparent";
      s.clip(ripped(tw, th, seed, rough, 0, 0));
      if (pic) {
        const show = printed(pic, tone, inkOn(fill) === "#14120F" ? "#14120F" : fill, fill);
        const k = Math.max((tw + rough * 4) / show.width, (th + rough * 4) / show.height);
        s.drawImage(show, (-show.width * k) / 2, (-show.height * k) / 2, show.width * k, show.height * k);
      } else {
        s.save();
        s.translate(-sw / 2, -sh / 2);
        fibres(s, sw, sh, fill, seed + 2);
        s.restore();
      }
      if (dots && !pic) {
        s.fillStyle = isPale(fill) ? "rgba(70,30,0,.26)" : "rgba(255,255,255,.14)";
        for (let a = -sw; a < sw; a += 13)
          for (let b = -sh; b < sh; b += 13) {
            const [px, py] = [(a - b) * 0.707, (a + b) * 0.707];
            if (Math.abs(px) > sw / 2 || Math.abs(py) > sh / 2) continue;
            const r = 4.2 * clamp(0.25 + (py / sh + px / sw) * 0.9);
            if (r < 0.6) continue;
            s.beginPath();
            s.arc(px, py, r, 0, 7);
            s.fill();
          }
      }
      if (o.grid) {
        s.strokeStyle = "rgba(0,0,0,.2)";
        s.lineWidth = 2;
        for (let i = -Math.ceil(sw / 160) * 80; i < sw; i += 80) s.strokeRect(i, -sh, 80, sh * 2);
        for (let i = -Math.ceil(sh / 160) * 80; i < sh; i += 80) s.strokeRect(-sw, i, sw * 2, 80);
      }
    });
    at0(x, y, o, () => c.drawImage(piece, -piece.width / 2, -piece.height / 2));
  };
  /** One of the pictures, or whatever `id(w, h)` draws, as a photo print with a white edge, around x, y. */
  const print = (id, x, y, w, o = {}) => {
    const { h = w * 1.12, tone = "none", caption = "" } = o;
    const edge = w * 0.045;
    const foot = caption ? Math.max(58, w * 0.15) : edge * 2.4;
    if (typeof id !== "function" && !pics[id]) return false;
    at0(x, y, o, () => {
      rect(-w / 2, -h / 2, w, h, { fill: "#F8F6F0", shadow: 34 });
      dust(c, -w / 2, -h / 2, w, h, 0.2);
      const [iw, ih] = [w - 2 * edge, h - edge - foot];
      c.save();
      c.beginPath();
      c.rect(-iw / 2, -h / 2 + edge, iw, ih);
      c.clip();
      if (typeof id === "function") {
        c.translate(-iw / 2, -h / 2 + edge);
        id(iw, ih);
      } else {
        const show = printed(pics[id], tone, "#14120F", C.accent);
        const k = Math.max(iw / show.width, ih / show.height) * (o.zoom ?? 1);
        c.imageSmoothingQuality = "high";
        c.drawImage(show, -iw / 2 + (iw - show.width * k) * (o.fx ?? 0.5), -h / 2 + edge + (ih - show.height * k) * (o.fy ?? 0.4), show.width * k, show.height * k);
        seen(id, show.width * k);
      }
      c.restore();
      if (caption) text(caption, -w / 2 + edge * 1.2, h / 2 - foot / 2, { size: Math.max(34, w * 0.075), font: "body", align: "left", color: "#1A1815", max: iw, height: foot });
      if (o.tape) rect(-w * 0.16, -h / 2 - 24, w * 0.32, 48, { fill: "rgba(236,214,150,.82)" });
    });
    return true;
  };
  /** A thing cut out with scissors: x is its middle, y its foot, h its height. A picture with a background becomes a print. */
  const cutout = (id, x, y, h, o = {}) => {
    const pic = pics[id];
    if (!pic) return false;
    const { tone = "mono", outline = 11 } = o;
    const w = (pic.width / pic.height) * h;
    if (!isCut(pic)) {
      const wide = Math.min(w, h * 0.86);
      return print(id, x, y - h / 2, wide, { ...o, h, tone });
    }
    const pad = outline + 50;
    const piece = sheet(["cutout", idOf(pic), tone, Math.round(h), outline].join("|"), w + 2 * pad, h + 2 * pad, (s, sw, sh) => {
      const show = printed(pic, tone, "#14120F", C.accent);
      s.imageSmoothingQuality = "high";
      if (outline > 0) {
        const shape = new OffscreenCanvas(sw, sh);
        const f = shape.getContext("2d");
        for (let i = 0; i < 28; i++) f.drawImage(show, pad + Math.cos((i / 28) * 6.2832) * outline, pad + Math.sin((i / 28) * 6.2832) * outline, w, h);
        f.globalCompositeOperation = "source-in";
        f.fillStyle = "#F8F6F0";
        f.fillRect(0, 0, sw, sh);
        s.shadowColor = "rgba(0,0,0,.4)";
        s.shadowBlur = 24;
        s.shadowOffsetY = 12;
        s.drawImage(shape, 0, 0);
        s.shadowColor = "transparent";
      }
      s.drawImage(show, pad, pad, w, h);
    });
    at0(x, y, o, () => c.drawImage(piece, -piece.width / 2, -h - pad));
    seen(id, w);
    return true;
  };
  const seen = (id, w) => {
    const m = c.getTransform();
    stage.shown?.push({ id, wide: (Math.hypot(m.a, m.b) * w * stage.w) / c.canvas.width });
  };
  /** Heavy capitals on a strip of paper cut by hand, around x, y. */
  const strip = (str, x, y, o = {}) => {
    const { size = 170, fill = C.ink, max = W - 120, font = "poster", align = "center" } = o;
    const show = o.caps === false ? String(str) : String(str).toLocaleUpperCase();
    setFont(size, font);
    const s = Math.min(size, (size * (max - size * 0.4)) / Math.max(1, c.measureText(show).width));
    setFont(s, font);
    const inner = c.measureText(show).width;
    const [w, h] = [inner + s * 0.44, s * (font === "poster" ? 1.36 : 1.24)];
    const cx = align === "left" ? x + w / 2 : x;
    at0(cx, y, { ...o, rotate: o.rotate ?? -0.035 }, () => {
      const nick = (i) => (rnd(show.length * 7 + i) - 0.5) * s * 0.13;
      c.beginPath();
      [[-w / 2, -h / 2], [-w * 0.1, -h / 2], [w / 2, -h / 2], [w / 2, h * 0.1], [w / 2, h / 2], [w * 0.16, h / 2], [-w * 0.24, h / 2], [-w / 2, h / 2]].forEach(([px, py], i) => c.lineTo(px + nick(i), py + nick(i + 20)));
      c.closePath();
      paint({ fill, shadow: 26 });
      c.save();
      c.clip();
      dust(c, -w / 2 - 20, -h / 2 - 20, w + 40, h + 40, 0.3);
      c.restore();
      setFont(s, font);
      c.textAlign = "center";
      c.textBaseline = "alphabetic";
      c.fillStyle = o.color ?? inkOn(fill);
      c.fillText(show, 0, s * (font === "poster" ? 0.43 : 0.33));
    });
    return { w, h, size: s };
  };
  /** The spoken words as a designed headline from its top left corner: quiet words plain, `hi` in italics on a marker, `tag` in capitals on a strip. */
  const headline = (t, o = {}) => {
    const { x = SAFE.x, y = SAFE.y, w = SAFE.w, h = Math.min(H * 0.27, SAFE.h), size = 116, color = C.ink, from = 0, to = WORDS.length, align = "left" } = o;
    const hiFill = o.hiFill === undefined ? C.accent : o.hiFill;
    const tagFill = o.tagFill ?? C.ink;
    const words = o.words ? String(o.words).split(/\s+/).filter(Boolean).map((k) => ({ text: k, start: -1 })) : WORDS.slice(from, to);
    if (!words.length) return { x, y, w: 0, h: 0, bottom: y };
    const names = words.map((k) => plain(k.text));
    const chosen = (list) => {
      const found = new Set();
      for (const phrase of [].concat(list ?? [])) {
        const want = String(phrase).split(/\s+/).map(plain).filter(Boolean);
        for (let i = 0; want.length && i + want.length <= names.length; i++) if (want.every((k, n) => names[i + n] === k)) want.forEach((_, n) => found.add(i + n));
      }
      return found;
    };
    const [hi, tag] = [chosen(o.hi), chosen(o.tag)];
    const fontOf = (i, s) => {
      setFont(hi.has(i) ? s * 1.1 : s, hi.has(i) ? "accent" : "body");
      if (!hi.has(i)) c.font = c.font.replace("600", "700");
      c.letterSpacing = hi.has(i) ? "0px" : `${-s * 0.035}px`;
    };
    const lay = (s) => {
      const rows = [];
      let row = null;
      words.forEach((k, i) => {
        if (tag.has(i)) {
          const last = rows.at(-1);
          if (last?.tag && tag.has(i - 1)) last.str += ` ${k.text}`;
          else rows.push({ tag: true, str: k.text, start: k.start, h: s * 2.05 });
          row = null;
          return;
        }
        fontOf(i, s);
        const wide = c.measureText(k.text).width + (hi.has(i) ? s * 0.24 : 0);
        if (!row || row.w + s * 0.24 + wide > w) rows.push((row = { items: [], w: -s * 0.24, h: s * 1.13 }));
        row.items.push({ i, k, wide });
        row.w += s * 0.24 + wide;
      });
      return { rows, high: rows.reduce((n, r) => n + r.h, 0), wide: Math.max(0, ...rows.map((r) => r.w ?? 0)) };
    };
    c.save();
    let s = size;
    let made = lay(s);
    while (s > 40 && (made.high > h || made.wide > w)) made = lay((s *= 0.95));
    let top = y;
    for (const r of made.rows) {
      if (r.tag) {
        const p = r.start < 0.2 ? 1 : spring(t - r.start + 0.05, 22, 0.62);
        const look = { size: s * 1.62, fill: tagFill, max: w, ...(o.tagInk ? { color: o.tagInk } : {}) };
        c.letterSpacing = "0px";
        if (p > 0) strip(r.str.replace(/[,;:]$/, ""), align === "center" ? x + w / 2 : x, top + r.h * 0.5, { ...look, align, scale: lerp(1.5, 1, p), alpha: clamp(p * 2.5) });
      } else {
        let px = align === "center" ? x + (w - r.w) / 2 : x;
        const base = top + s * 0.86;
        for (const { i, k, wide } of r.items) {
          const p = k.start < 0.2 ? 1 : out((t - k.start + 0.06) / 0.24);
          if (p > 0) {
            const lit = hi.has(i);
            if (lit && hiFill) at0(px - s * 0.02, base - s * 0.34, { rotate: -0.018, alpha: clamp(p * 2) }, () => rect(-s * 0.04, -s * 0.56, (wide + s * 0.06) * p, s * 1.16, { fill: hiFill }));
            at0(px + (lit ? s * 0.12 : 0), base + (1 - p) * s * 0.4, { alpha: p }, () => {
              fontOf(i, s);
              c.textAlign = "left";
              c.textBaseline = "alphabetic";
              c.fillStyle = lit ? (hiFill ? (o.hiInk ?? inkOn(hiFill)) : C.accent) : color;
              c.fillText(k.text, 0, 0);
            });
          }
          px += wide + s * 0.24;
        }
      }
      top += r.h;
    }
    c.restore();
    return { x, y, w: made.wide, h: made.high, size: s, bottom: y + made.high };
  };
  /** Marks made with a marker, drawn as p goes from 0 to 1. x, y is the middle; for an arrow it is where it starts. */
  const scribble = (kind, x, y, w, h, o = {}) => {
    const { color = C.pop, width = 13, p = 1, t = 0 } = o;
    if (p <= 0) return;
    const boil = Math.floor(t * 6) * 3;
    const strokes = {
      circle: [Array.from({ length: 23 }, (_, i) => [Math.cos(-2 + i * 0.32) * (0.5 + i * 0.0025), Math.sin(-2 + i * 0.32) * (0.5 - i * 0.002)])],
      underline: [[[-0.5, -0.2], [0, -0.35], [0.5, -0.3]], [[0.46, 0.2], [0, 0.22], [-0.4, 0.4]]],
      strike: [[[-0.52, 0.12], [-0.1, -0.05], [0.52, -0.1]]],
      cross: [[[-0.5, -0.5], [0.05, 0.02], [0.5, 0.5]], [[0.5, -0.48], [0, 0.04], [-0.48, 0.5]]],
      check: [[[-0.5, 0.05], [-0.16, 0.48], [0.5, -0.5]]],
      crown: [[[-0.46, 0.5], [-0.5, -0.34], [-0.22, 0.08], [0, -0.5], [0.22, 0.08], [0.5, -0.38], [0.45, 0.5], [-0.46, 0.46]]],
      box: [[[-0.5, -0.48], [0.5, -0.5], [0.49, 0.5], [-0.5, 0.48], [-0.49, -0.5]]],
      up: [[[-0.5, 0.5], [-0.2, 0.12], [-0.02, 0.26], [0.5, -0.5]], [[0.2, -0.46], [0.5, -0.5], [0.47, -0.12]]],
      rays: Array.from({ length: 9 }, (_, i) => [[Math.cos(i * 0.698) * 0.36, Math.sin(i * 0.698) * 0.36], [Math.cos(i * 0.698) * 0.5, Math.sin(i * 0.698) * 0.5]]),
      arrow: [[[0, 0], [0.42, 0.18], [0.8, 0.62], [1, 1]]],
    }[kind] ?? [[[-0.5, 0], [0.5, 0]]];
    const round = kind === "circle" || kind === "underline" || kind === "arrow";
    strokes.forEach((s, n) => {
      const mine = clamp(p * strokes.length - n);
      for (let pass = 0; pass < 2; pass++)
        line(
          s.map(([a, b], i) => [x + a * w + (rnd(i * 3 + n * 31 + pass * 7 + boil) - 0.5) * width * 0.7, y + b * h + (rnd(i * 5 + n * 17 + pass * 11 + boil) - 0.5) * width * 0.7]),
          { color, width: pass ? width * 0.55 : width, curve: round, p: mine, arrow: kind === "arrow" && !pass && mine > 0.9 },
        );
    });
  };

  return {
    c, W, H, D, WORDS, C, SAFE, PICS: Object.keys(pics), SOURCES,
    clamp, lerp, prog, out, inOut, spring, wave, rnd, at, loud, number,
    group: at0, rect, circle, line, path, icon, text, say, ground, photo, card, receipt, phone, browser, chat, bars, ring, burst, shake, flash, camera, cursor, person,
    step, grain, land, torn, print, cutout, strip, headline, scribble,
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
  for (const p of stage.shown ?? []) if (p.id.startsWith("pic") && p.wide < 640) found.push(`${p.id} is only ${Math.round(p.wide)} wide, too small to read`);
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
  const time = Math.min(frame / 30, stage.seconds);
  const [at, next] = [whip(stage, frame), whip(stage, frame + 1)];
  seed = 1 + frame * 7919;
  if (!at && !next) {
    draw(time);
    return canvas.transferToImageBitmap();
  }
  // Everything but the ground goes past fast, smeared over the way it covers in one frame.
  stage.under = [];
  let grounds;
  try {
    draw(time);
  } finally {
    grounds = stage.under;
    stage.under = null;
  }
  const things = canvas.transferToImageBitmap();
  if (c.reset) c.reset();
  else canvas.width = w;
  c.setTransform(w / stage.w, 0, 0, h / stage.h, 0, 0);
  for (const paint of grounds) paint();
  c.setTransform(1, 0, 0, 1, 0, 0);
  const smears = 14;
  for (let i = 0; i < smears; i++) {
    c.globalAlpha = 1 / (1 + i * 0.75);
    c.drawImage(things, 0, lerp(next, at, i / (smears - 1)) * h);
  }
  c.globalAlpha = 1;
  things.close();
  return canvas.transferToImageBitmap();
}

/** How far a whip has moved the scene in a frame, in heights: up and away at its end, in from below at its start. */
const WHIP = 7;
function whip(stage, frame) {
  const left = Math.round(stage.seconds * 30) - frame;
  if (stage.leave && left < WHIP) return -1.15 * (1 - left / WHIP) ** 2.2;
  if (stage.enter && frame < WHIP) return 0.7 * (1 - frame / WHIP) ** 3;
  return 0;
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
