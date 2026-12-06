/**
 * The recall index file format (recalls.json). Shared by the builder script and the extension.
 * Bump FORMAT_VERSION on any breaking change; the extension refuses formats it does not know.
 */
export const FORMAT_VERSION = 1;

export interface RecallIndex {
  format: typeof FORMAT_VERSION;
  /** ISO timestamp of when the index was built. */
  generatedAt: string;
  source: 'CPSC';
  count: number;
  recalls: IndexRecall[];
}

export interface IndexRecall {
  /** CPSC recall number, e.g. "27104". */
  id: string;
  /** Recall date, YYYY-MM-DD. */
  date: string;
  title: string;
  /** Official CPSC notice. Every warning links here. */
  url: string;
  /** Brand and firm names, lower-cased and cleaned ("homeal us", "sleep number"). */
  brands: string[];
  /** Product names as CPSC lists them. */
  products: string[];
  /** Model, style, item or part numbers found in the notice, normalised (upper-case, letters and digits only). */
  models: string[];
  /** UPC/EAN/GTIN codes, normalised to 14 digits. */
  upcs: string[];
  /** Hazard summary, at most 300 characters; the full text is on the CPSC page. */
  hazard: string;
  /** What to do, at most 300 characters. */
  remedy: string;
  image?: string;
}
