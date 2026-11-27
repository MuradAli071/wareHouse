import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { extname } from 'node:path';
import multer from 'multer';
import { UPLOAD_DIRECTORY, UPLOAD_MAX_SIZE_BYTES } from '../config/environment.js';

const allowedImageTypes = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
]);

export const uploadLimits = {
  fileSize: UPLOAD_MAX_SIZE_BYTES,
};

export function imageFileFilter(_request, file, callback) {
  const extension = extname(file.originalname).toLowerCase();
  const expectedMimeType = allowedImageTypes.get(extension);

  if (!expectedMimeType || file.mimetype?.toLowerCase() !== expectedMimeType) {
    const error = new Error('Only JPG, JPEG, PNG, and WEBP images are allowed.');
    error.statusCode = 400;
    callback(error);
    return;
  }

  callback(null, true);
}

export function createUploadFilename(originalName) {
  const extension = extname(originalName).toLowerCase();
  return `${randomUUID()}${extension}`;
}

export function createImageUpload({
  uploadDirectory = UPLOAD_DIRECTORY,
  maxFileSize = UPLOAD_MAX_SIZE_BYTES,
} = {}) {
  mkdirSync(uploadDirectory, { recursive: true });

  const storage = multer.diskStorage({
    destination: (_request, _file, callback) => callback(null, uploadDirectory),
    filename: (_request, file, callback) => {
      callback(null, createUploadFilename(file.originalname));
    },
  });

  return multer({
    storage,
    limits: { fileSize: maxFileSize },
    fileFilter: imageFileFilter,
  });
}

export const upload = createImageUpload();
