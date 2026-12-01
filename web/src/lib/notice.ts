const NOTICE_KEY = "chathub-notice";

export type Notice = "accountDeleted";

export function leaveNotice(notice: Notice) {
  try {
    sessionStorage.setItem(NOTICE_KEY, notice);
  } catch {
    return;
  }
}

export function takeNotice(): Notice | null {
  try {
    const value = sessionStorage.getItem(NOTICE_KEY);
    sessionStorage.removeItem(NOTICE_KEY);
    return value === "accountDeleted" ? value : null;
  } catch {
    return null;
  }
}
