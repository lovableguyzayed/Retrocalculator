// The user's rates, kept on the phone.
//
// IndexedDB with "strict" durability, not localStorage: localStorage writes sit
// in memory for several seconds, so a rate was lost when the app was closed
// right after saving it.

import type { Category, Unit } from "./calc";

export interface SavedRate {
  name: string; // '' = the last rate that was typed without giving it a name
  category: Category;
  price: string;
  quantity: string;
  unit: Unit;
}

const DB_NAME = 'retro-calculator'; // the app's old name; changing it would lose everyone's saved rates
const STORE = 'data';
const KEY = 'saved-rates';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadRates(): Promise<SavedRate[]> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(KEY);
      request.onsuccess = () => resolve(request.result ?? []);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

// Reads, changes and writes in one transaction, so a change is always applied
// to what is really stored and can never overwrite rates we failed to load.
// Resolves only once the data is on disk.
export async function updateRates(change: (rates: SavedRate[]) => SavedRate[]): Promise<SavedRate[]> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite', { durability: 'strict' });
      const store = transaction.objectStore(STORE);
      const request = store.get(KEY);
      let next: SavedRate[] = [];
      request.onsuccess = () => {
        next = change(request.result ?? []);
        store.put(next, KEY);
      };
      transaction.oncomplete = () => resolve(next);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export function rateKey(rate: SavedRate): string {
  return `${rate.category}:${rate.name.toLowerCase()}`;
}

// Same name updates the old entry in place (today's price); a new name is added
// on top, so renaming never destroys the earlier rate.
export function addRate(rates: SavedRate[], rate: SavedRate): SavedRate[] {
  const exists = rates.some(r => rateKey(r) === rateKey(rate));
  const next = exists
    ? rates.map(r => (rateKey(r) === rateKey(rate) ? rate : r))
    : [rate, ...rates];
  if (!rate.name) return next;
  // Naming the rate that was just typed: drop the nameless copy.
  return next.filter(r => r.name || !isSameRate(r, rate));
}

export function removeRate(rates: SavedRate[], rate: SavedRate): SavedRate[] {
  return rates.filter(r => rateKey(r) !== rateKey(rate));
}

export function isSameRate(a: SavedRate, b: SavedRate): boolean {
  return a.price === b.price && a.quantity === b.quantity && a.unit === b.unit;
}

export function rateText(rate: SavedRate, unitNames: Record<Unit, string>): string {
  return `₹${rate.price} / ${rate.quantity === '1' ? '' : `${rate.quantity} `}${unitNames[rate.unit]}`;
}
