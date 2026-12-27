// client/js/i18n.js — every visible string comes from a catalog (S13).
let catalog = {};
let locale = "en";

// Browsers call it nb-NO or nn-NO; plain "no" is rare.
export const localeFor = (language) => (/^(no|nb|nn)(-|$)/i.test(language ?? "") ? "no" : "en");

export async function loadLocale(preferred) {
  locale = preferred ?? localeFor(navigator.language);
  const res = await fetch(`i18n/${locale}.json`);
  catalog = await res.json();
  if (globalThis.document?.documentElement) document.documentElement.lang = LANGUAGE[locale];
  return locale;
}
// What the page is written in, for whoever reads it aloud.
const LANGUAGE = { en: "en", no: "nb" };

// A missing key returns the key itself rather than blank: an untranslated
// string should be visibly wrong, not invisibly absent.
export function t(key, ...args) {
  const s = catalog[key];
  if (s === undefined) return key;
  return s.replace(/\{(\d+)\}/g, (_, i) => args[Number(i)] ?? "");
}

// Whether the catalogue has this key, for text whose key comes from the server.
export const known = (key) => catalog[key] !== undefined;

export function applyStatic(root = document) {
  for (const el of root.querySelectorAll("[data-i18n]")) {
    el.textContent = t(el.getAttribute("data-i18n"));
  }
  // A button with a sign on it instead of a word: the word is for whoever cannot see it.
  for (const el of root.querySelectorAll("[data-i18n-label]")) {
    const text = t(el.getAttribute("data-i18n-label"));
    el.setAttribute("aria-label", text);
    if (el.tagName === "BUTTON") el.title = text;
  }
}
