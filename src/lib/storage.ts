import { isNative } from './platform';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

const FS_DIR = Directory.Data;
const FS_FOLDER = 'lightdeco';

async function ensureDir(): Promise<void> {
  try {
    await Filesystem.mkdir({ path: FS_FOLDER, directory: FS_DIR, recursive: true });
  } catch {
    // already exists
  }
}

function fsPath(key: string): string {
  return `${FS_FOLDER}/${key}.json`;
}

export async function storageGet(key: string): Promise<string | null> {
  if (!isNative) {
    return localStorage.getItem(key);
  }
  try {
    const result = await Filesystem.readFile({
      path: fsPath(key),
      directory: FS_DIR,
      encoding: Encoding.UTF8,
    });
    return result.data as string;
  } catch {
    return null;
  }
}

export async function storageSet(key: string, value: string): Promise<void> {
  if (!isNative) {
    localStorage.setItem(key, value);
    return;
  }
  await ensureDir();
  await Filesystem.writeFile({
    path: fsPath(key),
    data: value,
    directory: FS_DIR,
    encoding: Encoding.UTF8,
    recursive: true,
  });
}

export async function storageRemove(key: string): Promise<void> {
  if (!isNative) {
    localStorage.removeItem(key);
    return;
  }
  try {
    await Filesystem.deleteFile({
      path: fsPath(key),
      directory: FS_DIR,
    });
  } catch {
    // not found, ignore
  }
}
