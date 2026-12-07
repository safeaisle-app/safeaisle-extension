/** Popup status text, kept separate from the DOM so it can be tested. */
export interface IndexStatus {
  ok: boolean;
  updated?: boolean;
  count?: number;
  generatedAt?: string;
  error?: string;
  kept?: number;
  checkedAt?: string;
}

export function timeAgo(iso: string, now: Date): string {
  const s = Math.max(0, (now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 90) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

const n = (x: number) => x.toLocaleString('en-US');

/** One line about the recall list. */
export function listLine(st: IndexStatus | undefined, now: Date): string {
  if (!st) return 'Not downloaded yet.';
  if (st.ok && st.count) return `${n(st.count)} recalls, built ${timeAgo(st.generatedAt!, now)}.`;
  if (st.kept) return `${n(st.kept)} recalls (last update failed, ${timeAgo(st.checkedAt!, now)}).`;
  return "Couldn't download the recall list yet. Checks start once it's available.";
}
