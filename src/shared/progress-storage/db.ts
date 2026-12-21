import { type IDBPDatabase, openDB } from 'idb'

const DB_NAME = 'nimeplay'
const DB_VERSION = 3

const BASE_STORES = ['progress', 'prefs']
const LEGACY_V2_STORES = ['jikan', 'animeDetail', 'jikanData', 'skipTimes']

let dbPromise: Promise<IDBPDatabase> | null = null

export function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof indexedDB !== 'undefined'
}

function ensureStores(db: IDBPDatabase, stores: string[]): void {
  for (const store of stores) if (!db.objectStoreNames.contains(store)) db.createObjectStore(store)
}

function dropStores(db: IDBPDatabase, stores: string[]): void {
  for (const store of stores) if (db.objectStoreNames.contains(store)) db.deleteObjectStore(store)
}

function upgrade(db: IDBPDatabase, oldVersion: number): void {
  ensureStores(db, BASE_STORES)
  if (oldVersion < 2) dropStores(db, LEGACY_V2_STORES)
  if (oldVersion < 3) {
    dropStores(db, ['progress'])
    db.createObjectStore('progress')
  }
}

export function getDb(): Promise<IDBPDatabase> {
  if (!dbPromise) dbPromise = openDB(DB_NAME, DB_VERSION, { upgrade })
  return dbPromise
}
