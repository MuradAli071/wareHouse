import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, unlinkSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { UPLOAD_DIRECTORY, WAREHOUSE_TIME_ZONE } from '../config/environment.js';
import {
  createStoredImagePath,
  getStoredImageFilename,
  getUploadFilePath,
  isGeneratedImageFilename,
} from '../utils/assetImagePath.js';
import { HttpError } from '../utils/httpError.js';

const defaultPage = 1;
const defaultLimit = 20;
const maximumLimit = 100;
const allowedStatuses = new Set(['Available', 'In use', 'Under repair', 'Missing', 'Retired']);
const locationFields = [
  ['zone', 'Zone'],
  ['aisle', 'Aisle'],
  ['rack', 'Rack'],
  ['shelfBin', 'Shelf/Bin'],
];

function getZonedDateParts(date, timeZone, includeTime = false) {
  const options = {
    timeZone,
    calendar: 'iso8601',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  };
  if (includeTime) {
    Object.assign(options, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
  }

  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', options)
      .formatToParts(date)
      .filter(({ type }) => type !== 'literal')
      .map(({ type, value }) => [type, Number(value)]),
  );
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour ?? 0,
    minute: parts.minute ?? 0,
    second: parts.second ?? 0,
  };
}

function localMidnightToUtc(parts, timeZone) {
  const localMidnightAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day);
  let candidate = localMidnightAsUtc;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const localParts = getZonedDateParts(new Date(candidate), timeZone, true);
    const representedLocalTimeAsUtc = Date.UTC(
      localParts.year,
      localParts.month - 1,
      localParts.day,
      localParts.hour,
      localParts.minute,
      localParts.second,
    );
    const correction = localMidnightAsUtc - representedLocalTimeAsUtc;
    if (correction === 0) {
      return new Date(candidate).toISOString();
    }
    candidate += correction;
  }

  throw new Error(`Could not calculate a local day boundary for ${timeZone}.`);
}

function getLocalDayUtcRange(now, timeZone) {
  const today = getZonedDateParts(now, timeZone);
  const tomorrowDate = new Date(Date.UTC(today.year, today.month - 1, today.day + 1));
  const tomorrow = {
    year: tomorrowDate.getUTCFullYear(),
    month: tomorrowDate.getUTCMonth() + 1,
    day: tomorrowDate.getUTCDate(),
  };

  return {
    startOfDay: localMidnightToUtc(today, timeZone),
    endOfDay: localMidnightToUtc(tomorrow, timeZone),
  };
}

function requiredText(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new HttpError(400, `${label} is required and must not be empty.`);
  }
  return value.trim();
}

function optionalText(value, label) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new HttpError(400, `${label} must be text.`);
  }
  const normalized = value.trim();
  if (normalized.length > 120) {
    throw new HttpError(400, `${label} must be 120 characters or fewer.`);
  }
  return normalized || null;
}

function assetStatus(value, defaultValue = 'Available') {
  const status = value === undefined ? defaultValue : value;
  if (typeof status !== 'string' || !allowedStatuses.has(status)) {
    throw new HttpError(400, 'Status must be Available, In use, Under repair, Missing, or Retired.');
  }
  return status;
}

function csvCell(value) {
  const text = String(value ?? '');
  const safeText = /^[\u0000-\u0020]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

async function restoreReplacementFiles(stagedImage, uploadedFile, uploadDirectory) {
  const errors = [];
  try {
    restoreStagedImage(stagedImage);
  } catch (error) {
    errors.push(error);
  }
  try {
    await removeUploadedFile(uploadedFile, uploadDirectory);
  } catch (error) {
    errors.push(error);
  }
  if (errors.length > 0) {
    throw new AggregateError(errors, 'Asset image replacement cleanup failed.');
  }
}

function positiveInteger(value, label, defaultValue, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new HttpError(400, `${label} must be a positive integer.`);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new HttpError(400, `${label} must be between 1 and ${maximum}.`);
  }
  return parsed;
}

function databaseId(value) {
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new HttpError(400, 'Asset database ID must be a positive integer.');
  }
  return Number(value);
}

function isDuplicateAssetId(error) {
  return error?.code === 'SQLITE_CONSTRAINT_UNIQUE';
}

function getUploadedFilePath(file, uploadDirectory) {
  if (!file || typeof file.filename !== 'string' || typeof file.path !== 'string') {
    throw new HttpError(400, 'An image file is required.');
  }
  if (!isGeneratedImageFilename(file.filename)) {
    throw new Error('Uploaded image has an invalid generated filename.');
  }

  const expectedPath = getUploadFilePath(file.filename, uploadDirectory);
  if (resolve(file.path) !== expectedPath) {
    throw new Error('Uploaded image is outside the configured upload directory.');
  }
  return expectedPath;
}

function isPng(data) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (data.length < 20 || !data.subarray(0, 8).equals(signature)) {
    return false;
  }

  let offset = 8;
  let hasHeader = false;
  let hasImageData = false;
  while (offset + 12 <= data.length) {
    const chunkLength = data.readUInt32BE(offset);
    const chunkEnd = offset + 12 + chunkLength;
    if (chunkEnd > data.length) {
      return false;
    }

    const chunkType = data.toString('ascii', offset + 4, offset + 8);
    if (!hasHeader) {
      if (chunkType !== 'IHDR' || chunkLength !== 13) {
        return false;
      }
      hasHeader = data.readUInt32BE(offset + 8) > 0 && data.readUInt32BE(offset + 12) > 0;
      if (!hasHeader) {
        return false;
      }
    } else if (chunkType === 'IHDR') {
      return false;
    }

    if (chunkType === 'IDAT') {
      hasImageData = true;
    }
    if (chunkType === 'IEND') {
      return chunkLength === 0 && hasImageData && chunkEnd === data.length;
    }
    offset = chunkEnd;
  }
  return false;
}

function isJpeg(data) {
  if (
    data.length < 12 ||
    data[0] !== 0xff ||
    data[1] !== 0xd8 ||
    data[data.length - 2] !== 0xff ||
    data[data.length - 1] !== 0xd9
  ) {
    return false;
  }

  let offset = 2;
  let hasFrame = false;
  while (offset < data.length - 2) {
    if (data[offset] !== 0xff) {
      return false;
    }
    while (data[offset] === 0xff) {
      offset += 1;
    }
    const marker = data[offset];
    offset += 1;
    if (marker === 0xda) {
      return hasFrame && offset + 2 <= data.length - 2;
    }
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (offset + 2 > data.length - 2) {
      return false;
    }
    const segmentLength = data.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > data.length - 2) {
      return false;
    }
    if (
      [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)
    ) {
      hasFrame =
        segmentLength >= 8 &&
        data.readUInt16BE(offset + 3) > 0 &&
        data.readUInt16BE(offset + 5) > 0;
    }
    offset += segmentLength;
  }
  return false;
}

function isWebp(data) {
  if (
    data.length < 20 ||
    data.toString('ascii', 0, 4) !== 'RIFF' ||
    data.readUInt32LE(4) !== data.length - 8 ||
    data.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    return false;
  }

  let offset = 12;
  let hasImageChunk = false;
  while (offset + 8 <= data.length) {
    const chunkLength = data.readUInt32LE(offset + 4);
    const chunkEnd = offset + 8 + chunkLength + (chunkLength % 2);
    if (chunkEnd > data.length) {
      return false;
    }
    const chunkType = data.toString('ascii', offset, offset + 4);
    if (['VP8 ', 'VP8L', 'VP8X'].includes(chunkType)) {
      hasImageChunk = true;
    }
    offset = chunkEnd;
  }
  return hasImageChunk && offset === data.length;
}

function validateImageContents(filePath, filename) {
  const data = readFileSync(filePath);
  const extension = extname(filename).toLowerCase();
  const matchesFormat =
    (extension === '.png' && isPng(data)) ||
    ((extension === '.jpg' || extension === '.jpeg') && isJpeg(data)) ||
    (extension === '.webp' && isWebp(data));

  if (!matchesFormat) {
    throw new HttpError(
      400,
      data.length === 0
        ? 'The uploaded image file is empty.'
        : 'The uploaded file content does not match a supported image format.',
    );
  }
}

async function removeUploadedFile(file, uploadDirectory) {
  if (!file) {
    return;
  }

  const filePath = getUploadedFilePath(file, uploadDirectory);
  try {
    await unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
}

function stageAssociatedImage(imagePath, uploadDirectory, renameImage = renameSync) {
  const filename = getStoredImageFilename(imagePath);
  if (!filename) {
    return null;
  }

  const filePath = getUploadFilePath(filename, uploadDirectory);
  const stagedPath = resolve(uploadDirectory, `.${filename}.${randomUUID()}.deleting`);
  try {
    renameImage(filePath, stagedPath);
    return { filePath, stagedPath };
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

function restoreStagedImage(stagedImage, renameImage = renameSync) {
  if (stagedImage) {
    renameImage(stagedImage.stagedPath, stagedImage.filePath);
  }
}

export function createAssetService(
  assetRepository,
  {
    uploadDirectory = UPLOAD_DIRECTORY,
    timeZone = WAREHOUSE_TIME_ZONE,
    clock = () => new Date(),
    unlinkStagedImage = unlinkSync,
    renameStagedImage = renameSync,
  } = {},
) {
  if (!assetRepository) {
    throw new TypeError('An asset repository is required.');
  }

  return {
    async createAsset(input, uploadedFile, changedBy) {
      try {
        const uploadedFilePath = getUploadedFilePath(uploadedFile, uploadDirectory);
        validateImageContents(uploadedFilePath, uploadedFile.filename);
        if (!input || typeof input !== 'object' || Array.isArray(input)) {
          throw new HttpError(400, 'Request fields are required.');
        }
        if (
          Object.hasOwn(input, 'created_at') ||
          Object.hasOwn(input, 'createdAt') ||
          Object.hasOwn(input, 'updated_at') ||
          Object.hasOwn(input, 'updatedAt')
        ) {
          throw new HttpError(400, 'Asset timestamps are generated by the server and cannot be supplied.');
        }

        const assetId = requiredText(input.assetId ?? input.asset_id, 'Asset ID');
        const category = requiredText(input.category, 'Category');
        const location = Object.fromEntries(
          locationFields.map(([field, label]) => [field, optionalText(input[field], label)]),
        );
        const status = assetStatus(input.status);
        try {
          return assetRepository.createAsset({
            assetId,
            category,
            ...location,
            status,
            imagePath: createStoredImagePath(uploadedFile.filename),
            changedBy,
          });
        } catch (error) {
          if (isDuplicateAssetId(error)) {
            throw new HttpError(409, 'An asset with this Asset ID already exists.');
          }
          throw error;
        }
      } catch (error) {
        if (!uploadedFile) {
          throw error;
        }

        try {
          await removeUploadedFile(uploadedFile, uploadDirectory);
        } catch (cleanupError) {
          throw new AggregateError(
            [error, cleanupError],
            'Asset creation failed and the uploaded image could not be removed.',
          );
        }
        throw error;
      }
    },

    async updateAsset(id, input, uploadedFile, changedBy) {
      let assetDatabaseId;
      let existing;
      let updates;
      try {
        if (!input || typeof input !== 'object' || Array.isArray(input)) {
          throw new HttpError(400, 'Asset fields are required.');
        }
        if (
          Object.hasOwn(input, 'created_at') ||
          Object.hasOwn(input, 'createdAt') ||
          Object.hasOwn(input, 'updated_at') ||
          Object.hasOwn(input, 'updatedAt')
        ) {
          throw new HttpError(400, 'Asset timestamps are generated by the server and cannot be supplied.');
        }

        assetDatabaseId = databaseId(id);
        existing = assetRepository.getAssetById(assetDatabaseId);
        if (!existing) {
          throw new HttpError(404, 'Asset not found.');
        }

        updates = { changedBy };
        if (Object.hasOwn(input, 'assetId') || Object.hasOwn(input, 'asset_id')) {
          updates.assetId = requiredText(input.assetId ?? input.asset_id, 'Asset ID');
        }
        if (Object.hasOwn(input, 'category')) {
          updates.category = requiredText(input.category, 'Category');
        }
        for (const [field, label] of locationFields) {
          if (Object.hasOwn(input, field)) {
            updates[field] = optionalText(input[field], label);
          }
        }
        if (Object.hasOwn(input, 'status')) {
          updates.status = assetStatus(input.status);
        }
      } catch (error) {
        try {
          await removeUploadedFile(uploadedFile, uploadDirectory);
        } catch (cleanupError) {
          throw new AggregateError(
            [error, cleanupError],
            'Asset update validation failed and the uploaded image could not be removed.',
          );
        }
        throw error;
      }

      let stagedImage = null;
      let previousMovementHistory = [];
      let replacementImagePath;
      if (uploadedFile) {
        try {
          const uploadedFilePath = getUploadedFilePath(uploadedFile, uploadDirectory);
          validateImageContents(uploadedFilePath, uploadedFile.filename);
          previousMovementHistory = assetRepository.getAssetMovementHistory(assetDatabaseId);
          replacementImagePath = createStoredImagePath(uploadedFile.filename);
          stagedImage = stageAssociatedImage(existing.image_path, uploadDirectory);
        } catch (error) {
          try {
            await removeUploadedFile(uploadedFile, uploadDirectory);
          } catch (cleanupError) {
            throw new AggregateError(
              [error, cleanupError],
              'Asset image validation failed and the uploaded image could not be removed.',
            );
          }
          throw error;
        }
      }

      if (uploadedFile) {
        updates.imagePath = replacementImagePath;
      }

      let updated;
      try {
        updated = assetRepository.updateAsset(assetDatabaseId, updates);
      } catch (error) {
        try {
          await restoreReplacementFiles(stagedImage, uploadedFile, uploadDirectory);
        } catch (cleanupError) {
          throw new AggregateError(
            [error, cleanupError],
            'Asset update failed and its image files could not be restored.',
          );
        }
        if (isDuplicateAssetId(error)) {
          throw new HttpError(409, 'An asset with this Asset ID already exists.');
        }
        throw error;
      }

      if (!updated) {
        await restoreReplacementFiles(stagedImage, uploadedFile, uploadDirectory);
        throw new HttpError(404, 'Asset not found.');
      }

      if (stagedImage) {
        try {
          unlinkStagedImage(stagedImage.stagedPath);
        } catch (error) {
          if (error.code === 'ENOENT') {
            return updated;
          }

          const compensationErrors = [];
          try {
            if (!assetRepository.restoreAssetSnapshot(existing, previousMovementHistory)) {
              throw new Error('The previous asset record could not be restored.');
            }
          } catch (restoreError) {
            compensationErrors.push(restoreError);
          }
          try {
            await restoreReplacementFiles(stagedImage, uploadedFile, uploadDirectory);
          } catch (restoreError) {
            compensationErrors.push(restoreError);
          }
          if (compensationErrors.length > 0) {
            throw new AggregateError(
              [error, ...compensationErrors],
              `Asset image replacement compensation failed (databaseId=${assetDatabaseId}, assetId=${existing.asset_id}).`,
            );
          }
          throw new HttpError(500, 'The image could not be safely replaced. The previous asset details were restored.');
        }
      }

      return updated;
    },

    listAssets(query = {}) {
      const page = positiveInteger(query.page, 'page', defaultPage);
      const limit = positiveInteger(query.limit, 'limit', defaultLimit, maximumLimit);
      const offset = (page - 1) * limit;
      if (!Number.isSafeInteger(offset)) {
        throw new HttpError(400, 'Requested page is too large.');
      }

      const total = assetRepository.getAssetCount();
      const assets = assetRepository.getAllAssets({ limit, offset });
      return {
        assets,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    },

    getAsset(id) {
      const asset = assetRepository.getAssetById(databaseId(id));
      if (!asset) {
        throw new HttpError(404, 'Asset not found.');
      }
      return asset;
    },

    getAssetMovementHistory(id) {
      const assetDatabaseId = databaseId(id);
      this.getAsset(assetDatabaseId);
      return assetRepository.getAssetMovementHistory(assetDatabaseId);
    },

    searchAssets(query = {}) {
      const assetId = requiredText(query.assetId, 'assetId search query');
      const assets = assetRepository.searchAssetsByAssetId(assetId);
      return { assets, total: assets.length };
    },

    exportAssetsCsv() {
      const columns = [
        ['Asset ID', (asset) => asset.asset_id],
        ['Category', (asset) => asset.category],
        ['Zone', (asset) => asset.zone],
        ['Aisle', (asset) => asset.aisle],
        ['Rack', (asset) => asset.rack],
        ['Shelf/Bin', (asset) => asset.shelf_bin],
        ['Status', (asset) => asset.status],
        ['Created At', (asset) => asset.created_at],
        ['Updated At', (asset) => asset.updated_at],
        ['Has Photo', (asset) => (asset.image_path ? 'Yes' : 'No')],
      ];
      const rows = assetRepository.getAllAssets();
      return [
        columns.map(([label]) => csvCell(label)).join(','),
        ...rows.map((asset) =>
          columns.map(([, getValue]) => csvCell(getValue(asset))).join(','),
        ),
      ].join('\r\n');
    },

    getDashboardSummary() {
      const summary = assetRepository.getDashboardSummary(
        getLocalDayUtcRange(clock(), timeZone),
      );
      return { ...summary, timeZone };
    },

    deleteAsset(id) {
      const assetDatabaseId = databaseId(id);
      const asset = assetRepository.getAssetById(assetDatabaseId);
      if (!asset) {
        throw new HttpError(404, 'Asset not found.');
      }
      const movementHistory = assetRepository.getAssetMovementHistory(assetDatabaseId);

      const stagedImage = stageAssociatedImage(asset.image_path, uploadDirectory, renameStagedImage);
      try {
        if (!assetRepository.deleteAssetById(assetDatabaseId)) {
          throw new HttpError(404, 'Asset not found.');
        }
      } catch (error) {
        try {
          restoreStagedImage(stagedImage, renameStagedImage);
        } catch (restoreError) {
          throw new AggregateError(
            [error, restoreError],
            `Asset deletion compensation failed (databaseId=${asset.id}, assetId=${asset.asset_id}, imagePath=${asset.image_path ?? 'none'}, stagedPath=${stagedImage?.stagedPath ?? 'none'}); the image could not be restored.`,
          );
        }
        throw error;
      }

      if (stagedImage) {
        try {
          unlinkStagedImage(stagedImage.stagedPath);
        } catch (error) {
          if (error.code !== 'ENOENT') {
            const compensationErrors = [];
            try {
              restoreStagedImage(stagedImage, renameStagedImage);
            } catch (restoreError) {
              compensationErrors.push(restoreError);
            }
            try {
              if (!assetRepository.restoreAsset(asset, movementHistory)) {
                throw new Error('Asset database record could not be restored.');
              }
            } catch (restoreError) {
              compensationErrors.push(restoreError);
            }
            if (compensationErrors.length > 0) {
              throw new AggregateError(
                [error, ...compensationErrors],
                `Image deletion compensation failed (databaseId=${asset.id}, assetId=${asset.asset_id}, imagePath=${asset.image_path}, stagedPath=${stagedImage.stagedPath}); the asset could not be fully restored.`,
              );
            }
            throw new HttpError(
              500,
              `Could not remove image for assetId=${asset.asset_id} at ${stagedImage.stagedPath}; the asset was restored.`,
            );
          }
        }
      }
      return asset;
    },
  };
}
