// Size cap for parsing whole article pages, shared by the content and relation crawlers.
/**
 * Largest whole article page that is parsed. Parsing builds several cheerio DOMs of the page (platform, WordPress API,
 * body, non-body links), which on a 6 MiB page exhausts the worker's default 259 MB heap; 2 of 154,681 recorded article
 * pages were larger than this (2026-12-11). Feeds keep MAX_RESPONSE_BYTES.
 */
export const MAX_ARTICLE_HTML_BYTES = 3 * 1024 * 1024;
export const ARTICLE_PAGE_TOO_LARGE = 'article_page_too_large';
/** Failure codes for a page over a size cap. It stays over it, so retrying it weekly only repeats the request. */
export const TOO_LARGE = /^(?:response|page)-too-large$/;
export const TOO_LARGE_RETRY_DAYS = 365;
