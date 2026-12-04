'use client';
import { useSyncExternalStore } from 'react';
import { gmBySlug } from './tiers';

// A főoldalon a játékmód fül az URL hash-ében él (/#vanilla), így egy oldalon marad minden nézet, és a link megosztható.
const EVT = 'lt:mode';
const subscribe = (cb) => {
  window.addEventListener('hashchange', cb);
  window.addEventListener('popstate', cb);
  window.addEventListener(EVT, cb);
  return () => { window.removeEventListener('hashchange', cb); window.removeEventListener('popstate', cb); window.removeEventListener(EVT, cb); };
};
const snapshot = () => {
  const h = decodeURIComponent(window.location.hash.replace(/^#/, '')).toLowerCase();
  return gmBySlug(h) ? h : '';
};

// '' = Összes, különben a játékmód slug-ja
export const useMode = () => useSyncExternalStore(subscribe, snapshot, () => '');

export function setMode(slug) {
  history.pushState(null, '', slug ? `/#${slug}` : window.location.pathname + window.location.search);
  window.dispatchEvent(new Event(EVT));
  window.scrollTo({ top: 0 });
}
