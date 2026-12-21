import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type InstallerDownload = {
  url: string;
  sha512: string;
  folder: string;
  onProgress: (percent: number) => void;
};

export async function downloadInstaller({ url, sha512, folder, onProgress }: InstallerDownload): Promise<string> {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status} ${url}`);
  const total = Number(response.headers.get('content-length')) || 0;
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  const file = path.join(folder, path.basename(new URL(url).pathname));
  const partial = `${file}.downloading`;
  const out = fs.createWriteStream(partial);
  const hash = crypto.createHash('sha512');
  let received = 0;
  for await (const chunk of response.body) {
    hash.update(chunk);
    out.write(chunk);
    received += chunk.length;
    if (total > 0) onProgress(Math.floor((received / total) * 100));
  }
  await new Promise<void>((resolve, reject) => out.end((error?: Error | null) => (error ? reject(error) : resolve())));
  if (hash.digest('base64') !== sha512) {
    fs.rmSync(partial, { force: true });
    throw new Error('the download is damaged');
  }
  fs.renameSync(partial, file);
  return file;
}
