import { basename, isAbsolute, relative, resolve } from 'node:path';

const generatedImageFilename =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|jpeg|png|webp)$/i;

export function isGeneratedImageFilename(filename) {
  return typeof filename === 'string' && generatedImageFilename.test(filename);
}

export function createStoredImagePath(filename) {
  if (!isGeneratedImageFilename(filename)) {
    throw new TypeError('Invalid generated image filename.');
  }
  return `/uploads/${filename}`;
}

export function getStoredImageFilename(imagePath) {
  if (imagePath === null || imagePath === undefined) {
    return null;
  }
  if (typeof imagePath !== 'string' || !imagePath.startsWith('/uploads/')) {
    throw new Error('Stored asset image path is invalid.');
  }

  const filename = imagePath.slice('/uploads/'.length);
  if (!isGeneratedImageFilename(filename) || basename(filename) !== filename) {
    throw new Error('Stored asset image path is invalid.');
  }
  return filename;
}

export function getUploadFilePath(filename, uploadDirectory) {
  if (!isGeneratedImageFilename(filename)) {
    throw new TypeError('Invalid generated image filename.');
  }

  const directory = resolve(uploadDirectory);
  const filePath = resolve(directory, filename);
  const relativePath = relative(directory, filePath);
  if (!relativePath || relativePath.startsWith('..') || isAbsolute(relativePath)) {
    throw new TypeError('Image path must remain inside the upload directory.');
  }
  return filePath;
}
