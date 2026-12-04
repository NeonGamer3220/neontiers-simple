'use client';
import { useSyncExternalStore } from 'react';

const EVT = 'lt:q';
const subscribe = (cb) => {
  window.addEventListener('popstate', cb);
  window.addEventListener(EVT, cb);
  return () => { window.removeEventListener('popstate', cb); window.removeEventListener(EVT, cb); };
};
const snapshot = () => new URLSearchParams(window.location.search).get('q') || '';

export const useQuery = () => useSyncExternalStore(subscribe, snapshot, () => '');
export const notifyQuery = () => window.dispatchEvent(new Event(EVT));
