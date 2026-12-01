export const messageSizes = ["small", "default", "large"] as const;
export type MessageSize = (typeof messageSizes)[number];

const SIZE_KEY = "chathub-message-size";
const PATTERN_KEY = "chathub-wallpaper-pattern";
const NO_PATTERN_CLASS = "no-pattern";

export const preferencesScript = `(function(){try{var d=document.documentElement;var s=localStorage.getItem(${JSON.stringify(SIZE_KEY)});if(s===${JSON.stringify(messageSizes[0])}||s===${JSON.stringify(messageSizes[2])})d.setAttribute("data-msg-size",s);if(localStorage.getItem(${JSON.stringify(PATTERN_KEY)})==="off")d.classList.add(${JSON.stringify(NO_PATTERN_CLASS)})}catch(e){}})()`;

export interface Preferences {
  messageSize: MessageSize;
  pattern: boolean;
}

const listeners = new Set<() => void>();
let snapshot: Preferences | null = null;
const serverSnapshot: Preferences = { messageSize: "default", pattern: true };

function read(): Preferences {
  const root = document.documentElement;
  const size = root.getAttribute("data-msg-size");
  return {
    messageSize: size === "small" || size === "large" ? size : "default",
    pattern: !root.classList.contains(NO_PATTERN_CLASS),
  };
}

function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    return;
  }
}

function changed() {
  snapshot = read();
  for (const listener of [...listeners]) listener();
}

export function subscribePreferences(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPreferences(): Preferences {
  snapshot ??= read();
  return snapshot;
}

export function getServerPreferences(): Preferences {
  return serverSnapshot;
}

export function setMessageSize(size: MessageSize) {
  const root = document.documentElement;
  if (size === "default") root.removeAttribute("data-msg-size");
  else root.setAttribute("data-msg-size", size);
  store(SIZE_KEY, size === "default" ? null : size);
  changed();
}

export function setPattern(enabled: boolean) {
  document.documentElement.classList.toggle(NO_PATTERN_CLASS, !enabled);
  store(PATTERN_KEY, enabled ? null : "off");
  changed();
}
