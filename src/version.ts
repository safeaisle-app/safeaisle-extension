/** Formats the manifest version for display, e.g. "0.1.0" -> "v0.1.0". */
export function versionLabel(version: string): string {
  return version.startsWith('v') ? version : `v${version}`;
}
