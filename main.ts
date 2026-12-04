import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_IMAGE_BYTES = 1024 * 1024;
const MAX_DIMENSION_PX = 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_IEND_CHUNK = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);

function ensureDirectory(dirPath: string): void {
  fs.mkdirSync(dirPath, { recursive: true, mode: 0o755 });
  try {
    fs.chmodSync(dirPath, 0o755);
  } catch {
    // Platform filesystems without POSIX chmod support ignore mode updates.
  }
}

function loadValidatedImage(imagePath: string): Buffer {
  const data = fs.readFileSync(imagePath);
  if (data.length === 0 || data.length > MAX_IMAGE_BYTES) {
    throw new Error(`Invalid image size: ${data.length} bytes (limit ${MAX_IMAGE_BYTES})`);
  }
  if (data.length < PNG_SIGNATURE.length || !data.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    throw new Error('Source image does not carry a valid PNG signature');
  }
  if (data.length < 33 || data.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error('Source image is missing a valid PNG IHDR chunk');
  }
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  if (width === 0 || height === 0 || width > MAX_DIMENSION_PX || height > MAX_DIMENSION_PX) {
    throw new Error(`PNG dimensions ${width}x${height} exceed ${MAX_DIMENSION_PX}x${MAX_DIMENSION_PX}`);
  }
  if (!data.subarray(data.length - PNG_IEND_CHUNK.length).equals(PNG_IEND_CHUNK)) {
    throw new Error('Source image is truncated (missing PNG IEND trailer)');
  }
  return data;
}

function main(): void {
  const repoDir = path.dirname(fileURLToPath(import.meta.url));
  const sourcePath = path.join(repoDir, 'entry.png');
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  const targetPath = path.join(outputDir, 'entry.png');

  ensureDirectory(outputDir);
  const imageBytes = loadValidatedImage(sourcePath);

  fs.writeFileSync(targetPath, imageBytes, { mode: 0o644 });
  try {
    fs.chmodSync(targetPath, 0o644);
  } catch {
    // Ignore chmod error on non-POSIX filesystems.
  }
}

main();
