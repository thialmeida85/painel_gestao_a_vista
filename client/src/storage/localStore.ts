import { DEFAULT_SETTINGS, type DatasetKind, type ImportedDataset, type LocalSettings } from "@/data/types";

const DATABASE_NAME = "painel-comercial-tv";
const DATABASE_VERSION = 1;
const DATASET_STORE = "datasets";
const SETTINGS_KEY = "painel-comercial-tv-settings-v1";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Este navegador não oferece armazenamento IndexedDB."));
      return;
    }
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(DATASET_STORE)) {
        database.createObjectStore(DATASET_STORE, { keyPath: "kind" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Não foi possível abrir o armazenamento local."));
  });
}

export async function saveDataset(dataset: ImportedDataset) {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(DATASET_STORE, "readwrite");
    transaction.objectStore(DATASET_STORE).put(dataset);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Falha ao salvar os dados locais."));
    transaction.onabort = () => reject(transaction.error ?? new Error("A gravação local foi cancelada."));
  });
  database.close();
}

export async function getDataset(kind: DatasetKind): Promise<ImportedDataset | undefined> {
  const database = await openDatabase();
  const result = await new Promise<ImportedDataset | undefined>((resolve, reject) => {
    const request = database.transaction(DATASET_STORE, "readonly").objectStore(DATASET_STORE).get(kind);
    request.onsuccess = () => resolve(request.result as ImportedDataset | undefined);
    request.onerror = () => reject(request.error ?? new Error("Não foi possível ler os dados locais."));
  });
  database.close();
  return result;
}

export async function getAllDatasets(): Promise<Partial<Record<DatasetKind, ImportedDataset>>> {
  const database = await openDatabase();
  const result = await new Promise<ImportedDataset[]>((resolve, reject) => {
    const request = database.transaction(DATASET_STORE, "readonly").objectStore(DATASET_STORE).getAll();
    request.onsuccess = () => resolve(request.result as ImportedDataset[]);
    request.onerror = () => reject(request.error ?? new Error("Não foi possível ler os dados locais."));
  });
  database.close();
  return Object.fromEntries(result.map((dataset) => [dataset.kind, dataset]));
}

export async function deleteDataset(kind: DatasetKind) {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(DATASET_STORE, "readwrite");
    transaction.objectStore(DATASET_STORE).delete(kind);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Não foi possível excluir a planilha local."));
  });
  database.close();
}

export async function clearDatasets() {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(DATASET_STORE, "readwrite");
    transaction.objectStore(DATASET_STORE).clear();
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Não foi possível limpar os dados locais."));
  });
  database.close();
}

export function getLocalSettings(): LocalSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<LocalSettings>;
    return {
      rotationSeconds: Number(parsed.rotationSeconds) || DEFAULT_SETTINGS.rotationSeconds,
      idleSeconds: Number(parsed.idleSeconds) || DEFAULT_SETTINGS.idleSeconds,
      lookerUrls: parsed.lookerUrls && typeof parsed.lookerUrls === "object" ? parsed.lookerUrls : {},
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveLocalSettings(settings: LocalSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}
