import type { Download } from './types';

const name = 'zungara-book-offline';
const storeName = 'downloads';
let opening: Promise<IDBDatabase> | undefined;

function database() {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); opening = undefined; };
        resolve(request.result);
      };
      request.onerror = () => reject(new Error('Хранилище уроков недоступно.'));
      request.onblocked = () => reject(new Error('Закрой другие вкладки приложения и попробуй снова.'));
    }).catch(error => { opening = undefined; throw error; });
  }
  return opening;
}

export async function readDownload<T>(key: string) {
  const db = await database();
  return new Promise<T | undefined>((resolve, reject) => {
    const request = db.transaction(storeName).objectStore(storeName).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('Не удалось открыть скачанный урок.'));
  });
}

// Read, validate the revision, and persist the action in one transaction across tabs.
export async function writeDownload<T>(key: string, change: (current: T | undefined) => T): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    const request = store.get(key);
    let next: T;
    transaction.oncomplete = () => resolve(next);
    transaction.onabort = () => reject(new Error('Не удалось сохранить урок. Проверь свободное место в браузере.'));
    request.onsuccess = () => {
      try {
        next = change(request.result);
        store.put(next, key);
      } catch (error) {
        reject(error);
        transaction.abort();
      }
    };
  });
}

export const savedLesson = (key: string) => readDownload<Download>(key);
export const updateLesson = (key: string, change: (current: Download | undefined) => Download) =>
  writeDownload<Download>(key, change);
