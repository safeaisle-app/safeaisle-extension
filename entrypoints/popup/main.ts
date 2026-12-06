import { versionLabel } from '@/src/version';

const el = document.querySelector<HTMLSpanElement>('#version');
if (el) el.textContent = versionLabel(browser.runtime.getManifest().version);
