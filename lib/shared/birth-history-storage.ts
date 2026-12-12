'use client';

import { useSyncExternalStore } from 'react';
import type { BirthFormState } from '@/components/BirthForm';
import {
  buildBaziHistoryLabel, buildBirthHistoryLabel, isSameBaziHistoryEntry, isSameBirthHistoryForm,
  isValidBaziTarget, mergeBirthHistory, normalizeBirthHistoryForm, parseBaziHistory, parseHistory,
  type BaziHistoryEntry, type StoredBirthHistoryEntry,
} from './birth-history';

const RECENT = 'ziwei_history';
const OBSERVATIONS = 'bazi_history';
const ENABLED = 'xuanshu_history_enabled';
const CHANGE = 'xuanshu:birth-history-change';
const MAX_ENTRIES = 10;

// null means no value; undefined means access failed. Never overwrite an unreadable list.
function read(key: string) {
  try { return window.localStorage.getItem(key); } catch { return undefined; }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
    return true;
  } catch { return false; }
}

function notify() {
  // The native storage event only reaches other tabs. Never put birth data in the event.
  window.dispatchEvent(new Event(CHANGE));
}

const localOptOut = new WeakSet<Window>();

function isEnabled() {
  if (typeof window === 'undefined' || localOptOut.has(window)) return false;
  const value = read(ENABLED);
  return value === null || value === 'true';
}

function setEnabled(enabled: boolean) {
  if (typeof window === 'undefined') return;
  // A failed preference write must not silently resume saving in this page.
  if (write(ENABLED, String(enabled))) localOptOut.delete(window);
  else if (!enabled) localOptOut.add(window);
  notify();
}

let sequence = 0;
function newEntry(form: BirthFormState) {
  const savedAt = Date.now();
  const id = globalThis.crypto?.randomUUID?.() ?? `${savedAt}-${++sequence}-${Math.random().toString(36).slice(2)}`;
  return { form, savedAt, id };
}

// Read at command time, not from the last render: a form can save twice and navigate
// away before React commits, or a different tab can change the preference.
function prepend<T extends StoredBirthHistoryEntry>(
  key: string, parse: (raw: string | null) => T[], entry: T, matches: (item: T) => boolean,
) {
  const raw = read(key);
  if (raw === undefined) return;
  const items = parse(raw);
  // Do not shrink an oversized legacy list just because an existing record was reopened.
  const limit = Math.max(MAX_ENTRIES, items.length);
  const next = [entry, ...items.filter(item => !matches(item))].slice(0, limit);
  if (write(key, JSON.stringify(next))) notify();
}

function save(input: BirthFormState) {
  if (!isEnabled()) return;
  const form = normalizeBirthHistoryForm(input);
  if (!form) return;
  const entry = { ...newEntry(form), label: buildBirthHistoryLabel(form) };
  prepend(RECENT, parseHistory, entry, item => isSameBirthHistoryForm(item.form, form));
}

function saveObservation(input: BirthFormState, targetYear: number, targetMonth?: number) {
  if (!isEnabled() || !isValidBaziTarget(targetYear, targetMonth)) return;
  const form = normalizeBirthHistoryForm(input);
  if (!form) return;
  const entry = { ...newEntry(form), targetYear, targetMonth, label: buildBaziHistoryLabel(form, targetYear, targetMonth) };
  prepend(OBSERVATIONS, parseBaziHistory, entry, item => isSameBaziHistoryEntry(item, form, targetYear, targetMonth));
}

function removeMatching<T>(key: string, parse: (raw: string | null) => T[], matches: (item: T) => boolean) {
  const raw = read(key);
  if (raw == null) return;
  const items = parse(raw);
  const kept = items.filter(item => !matches(item));
  if (kept.length !== items.length) write(key, JSON.stringify(kept));
}

function clear() {
  if (typeof window === 'undefined') return;
  write(RECENT, null);
  write(OBSERVATIONS, null);
  notify();
}

function views(people: StoredBirthHistoryEntry[], observations: BaziHistoryEntry[], enabled: boolean) {
  const history = mergeBirthHistory(people, observations);
  // Resolve legacy timestamp IDs against the list the user saw, then edit fresh storage.
  function remove(id: string) {
    const person = history.find(item => item.id === id);
    if (!person) return;
    const matches = (item: StoredBirthHistoryEntry) => isSameBirthHistoryForm(item.form, person.form);
    removeMatching(RECENT, parseHistory, matches);
    removeMatching(OBSERVATIONS, parseBaziHistory, matches);
    notify();
  }
  function removeObservation(id: string) {
    const selected = observations.find(item => item.id === id);
    if (!selected) return;
    removeMatching(OBSERVATIONS, parseBaziHistory, item => item.id === id
      && isSameBaziHistoryEntry(item, selected.form, selected.targetYear, selected.targetMonth));
    notify();
  }
  return {
    recent: { history, save, remove, clear, enabled, setEnabled },
    bazi: { history: observations, save: saveObservation, remove: removeObservation, enabled, setEnabled },
  };
}

const serverSnapshot = views([], [], true);
let cache: { recent: string | null | undefined; bazi: string | null | undefined; snapshot: typeof serverSnapshot } | undefined;

export function getBirthHistorySnapshot() {
  if (typeof window === 'undefined') return serverSnapshot;
  const recent = read(RECENT);
  const bazi = read(OBSERVATIONS);
  const enabled = isEnabled();
  if (cache && cache.recent === recent && cache.bazi === bazi && cache.snapshot.recent.enabled === enabled) {
    return cache.snapshot;
  }
  const snapshot = views(parseHistory(recent ?? null), parseBaziHistory(bazi ?? null), enabled);
  cache = { recent, bazi, snapshot };
  return snapshot;
}

export function subscribeBirthHistory(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === RECENT || event.key === OBSERVATIONS || event.key === ENABLED) onChange();
  };
  window.addEventListener(CHANGE, onChange);
  window.addEventListener('storage', onStorage);
  window.addEventListener('pageshow', onChange);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('pageshow', onChange);
  };
}

export function useBirthHistoryStore() {
  return useSyncExternalStore(subscribeBirthHistory, getBirthHistorySnapshot, () => serverSnapshot);
}
