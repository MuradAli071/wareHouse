const assetColumns = `
  id, asset_id, category, image_path, zone, aisle, rack, shelf_bin,
  status, created_at, updated_at
`;
const movementColumns = `
  id, asset_id, from_zone, from_aisle, from_rack, from_shelf_bin,
  to_zone, to_aisle, to_rack, to_shelf_bin, moved_by, moved_at
`;
const locationFields = ['zone', 'aisle', 'rack', 'shelf_bin'];
const allowedStatuses = new Set(['Available', 'In use', 'Under repair', 'Missing', 'Retired']);

function normalizeRequiredText(value, fieldName) {
  if (typeof value !== 'string') {
    throw new TypeError(`${fieldName} must be a non-empty string.`);
  }

  const normalized = value.trim();
  if (!normalized) {
    throw new TypeError(`${fieldName} must not be empty.`);
  }

  return normalized;
}

function normalizeDatabaseId(value) {
  const id = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new TypeError('Database ID must be a positive integer.');
  }
  return id;
}

function normalizeImagePath(value) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new TypeError('Image path must be a string or null.');
  }

  const normalized = value.trim();
  return normalized || null;
}

function normalizeOptionalText(value, fieldName) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new TypeError(`${fieldName} must be a string or null.`);
  }
  return value.trim() || null;
}

function normalizeStatus(value) {
  const status = value === undefined ? 'Available' : value;
  if (typeof status !== 'string' || !allowedStatuses.has(status)) {
    throw new TypeError('Status is not supported.');
  }
  return status;
}

function hasLocation(location) {
  return locationFields.some((field) => location[field] !== null);
}

function getLocationInputValue(input, field) {
  const inputField = field === 'shelf_bin' ? 'shelfBin' : field;
  if (Object.hasOwn(input, inputField)) {
    return input[inputField];
  }
  return inputField !== field && Object.hasOwn(input, field) ? input[field] : undefined;
}

function insertMovementRecord(insertMovement, assetId, from, to, movedBy, movedAt) {
  insertMovement.run({
    assetId,
    fromZone: from.zone,
    fromAisle: from.aisle,
    fromRack: from.rack,
    fromShelfBin: from.shelf_bin,
    toZone: to.zone,
    toAisle: to.aisle,
    toRack: to.rack,
    toShelfBin: to.shelf_bin,
    movedBy: normalizeRequiredText(movedBy, 'Operator'),
    movedAt,
  });
}

export function createAssetRepository(connection) {
  if (!connection || typeof connection.prepare !== 'function') {
    throw new TypeError('A SQLite database connection is required.');
  }

  const insertAsset = connection.prepare(`
    INSERT INTO assets (
      asset_id, category, image_path, zone, aisle, rack, shelf_bin,
      status, created_at, updated_at
    )
    VALUES (
      @assetId, @category, @imagePath, @zone, @aisle, @rack, @shelfBin,
      @status, @createdAt, @updatedAt
    )
  `);
  const getAssetById = connection.prepare(
    `SELECT ${assetColumns} FROM assets WHERE id = ?`,
  );
  const getAssetByImagePath = connection.prepare(
    `SELECT ${assetColumns} FROM assets WHERE image_path = ?`,
  );
  const getAllAssets = connection.prepare(
    `SELECT ${assetColumns} FROM assets ORDER BY created_at DESC, id DESC`,
  );
  const getPaginatedAssets = connection.prepare(
    `SELECT ${assetColumns} FROM assets
     ORDER BY created_at DESC, id DESC
     LIMIT ? OFFSET ?`,
  );
  const countAssets = connection.prepare('SELECT COUNT(*) AS total FROM assets');
  const getDashboardSummary = connection.prepare(`
    SELECT
      COUNT(*) AS totalAssets,
      COALESCE(SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END), 0)
        AS assetsAddedToday,
      COUNT(DISTINCT category) AS categoryCount
    FROM assets
  `);
  const insertMovement = connection.prepare(`
    INSERT INTO asset_movements (
      asset_id, from_zone, from_aisle, from_rack, from_shelf_bin,
      to_zone, to_aisle, to_rack, to_shelf_bin, moved_by, moved_at
    )
    VALUES (
      @assetId, @fromZone, @fromAisle, @fromRack, @fromShelfBin,
      @toZone, @toAisle, @toRack, @toShelfBin, @movedBy, @movedAt
    )
  `);
  const getMovementHistory = connection.prepare(`
    SELECT ${movementColumns}
    FROM asset_movements
    WHERE asset_id = ?
    ORDER BY moved_at DESC, id DESC
  `);
  const deleteAssetById = connection.prepare('DELETE FROM assets WHERE id = ?');
  const restoreAsset = connection.prepare(`
    INSERT INTO assets (
      id, asset_id, category, image_path, zone, aisle, rack, shelf_bin,
      status, created_at, updated_at
    )
    VALUES (
      @id, @assetId, @category, @imagePath, @zone, @aisle, @rack, @shelfBin,
      @status, @createdAt, @updatedAt
    )
  `);
  const updateAsset = connection.prepare(`
    UPDATE assets
    SET asset_id = @assetId,
        category = @category,
        image_path = @imagePath,
        zone = @zone,
        aisle = @aisle,
        rack = @rack,
        shelf_bin = @shelfBin,
        status = @status,
        updated_at = @updatedAt
    WHERE id = @id
  `);
  const restoreAssetSnapshot = connection.prepare(`
    UPDATE assets
    SET asset_id = @assetId,
        category = @category,
        image_path = @imagePath,
        zone = @zone,
        aisle = @aisle,
        rack = @rack,
        shelf_bin = @shelfBin,
        status = @status,
        created_at = @createdAt,
        updated_at = @updatedAt
    WHERE id = @id
  `);
  const deleteMovementHistory = connection.prepare('DELETE FROM asset_movements WHERE asset_id = ?');

  const createAssetTransaction = connection.transaction((input) => {
    const result = insertAsset.run({
      assetId: input.assetId,
      category: input.category,
      imagePath: input.imagePath,
      zone: input.zone,
      aisle: input.aisle,
      rack: input.rack,
      shelfBin: input.shelfBin,
      status: input.status,
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
    });
    const asset = getAssetById.get(Number(result.lastInsertRowid));
    if (hasLocation(asset)) {
      insertMovementRecord(
        insertMovement,
        asset.id,
        { zone: null, aisle: null, rack: null, shelf_bin: null },
        asset,
        input.changedBy,
        asset.created_at,
      );
    }
    return getAssetById.get(asset.id);
  });

  const restoreAssetTransaction = connection.transaction((asset, movements) => {
    restoreAsset.run({
      id: asset.id,
      assetId: asset.asset_id,
      category: asset.category,
      imagePath: asset.image_path,
      zone: asset.zone ?? null,
      aisle: asset.aisle ?? null,
      rack: asset.rack ?? null,
      shelfBin: asset.shelf_bin ?? null,
      status: asset.status ?? 'Available',
      createdAt: asset.created_at,
      updatedAt: asset.updated_at ?? asset.created_at,
    });
    for (const movement of movements) {
      insertMovementRecord(
        insertMovement,
        asset.id,
        {
          zone: movement.from_zone,
          aisle: movement.from_aisle,
          rack: movement.from_rack,
          shelf_bin: movement.from_shelf_bin,
        },
        {
          zone: movement.to_zone,
          aisle: movement.to_aisle,
          rack: movement.to_rack,
          shelf_bin: movement.to_shelf_bin,
        },
        movement.moved_by,
        movement.moved_at,
      );
    }
  });

  const restoreAssetSnapshotTransaction = connection.transaction((asset, movements) => {
    const result = restoreAssetSnapshot.run({
      id: asset.id,
      assetId: asset.asset_id,
      category: asset.category,
      imagePath: asset.image_path,
      zone: asset.zone ?? null,
      aisle: asset.aisle ?? null,
      rack: asset.rack ?? null,
      shelfBin: asset.shelf_bin ?? null,
      status: asset.status ?? 'Available',
      createdAt: asset.created_at,
      updatedAt: asset.updated_at ?? asset.created_at,
    });
    if (result.changes === 0) {
      return false;
    }
    deleteMovementHistory.run(asset.id);
    for (const movement of movements) {
      insertMovementRecord(
        insertMovement,
        asset.id,
        {
          zone: movement.from_zone,
          aisle: movement.from_aisle,
          rack: movement.from_rack,
          shelf_bin: movement.from_shelf_bin,
        },
        {
          zone: movement.to_zone,
          aisle: movement.to_aisle,
          rack: movement.to_rack,
          shelf_bin: movement.to_shelf_bin,
        },
        movement.moved_by,
        movement.moved_at,
      );
    }
    return true;
  });

  const updateAssetTransaction = connection.transaction((id, input) => {
    const existing = getAssetById.get(id);
    if (!existing) {
      return undefined;
    }

    const assetId = Object.hasOwn(input, 'assetId') || Object.hasOwn(input, 'asset_id')
      ? normalizeRequiredText(input.assetId ?? input.asset_id, 'Asset ID')
      : existing.asset_id;
    const category = Object.hasOwn(input, 'category')
      ? normalizeRequiredText(input.category, 'Category')
      : existing.category;
    const location = Object.fromEntries(
      locationFields.map((field) => {
        const value = getLocationInputValue(input, field);
        return [
          field,
          value === undefined ? existing[field] : normalizeOptionalText(value, field),
        ];
      }),
    );
    const status = Object.hasOwn(input, 'status')
      ? normalizeStatus(input.status)
      : existing.status;
    const imagePath = Object.hasOwn(input, 'imagePath')
      ? normalizeImagePath(input.imagePath)
      : existing.image_path;
    const updatedAt = new Date().toISOString();

    updateAsset.run({
      id,
      assetId,
      category,
      imagePath,
      zone: location.zone,
      aisle: location.aisle,
      rack: location.rack,
      shelfBin: location.shelf_bin,
      status,
      updatedAt,
    });

    const updated = getAssetById.get(id);
    const locationChanged = locationFields.some((field) => existing[field] !== updated[field]);
    if (locationChanged) {
      insertMovementRecord(
        insertMovement,
        id,
        existing,
        updated,
        input.changedBy,
        updatedAt,
      );
    }
    return updated;
  });

  return {
    createAsset(input) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new TypeError('Asset data must be an object.');
      }
      if (
        Object.hasOwn(input, 'created_at') ||
        Object.hasOwn(input, 'createdAt') ||
        Object.hasOwn(input, 'updated_at') ||
        Object.hasOwn(input, 'updatedAt')
      ) {
        throw new TypeError('Asset timestamps are generated by the server and cannot be supplied.');
      }

      const assetId = normalizeRequiredText(input.assetId ?? input.asset_id, 'Asset ID');
      const category = normalizeRequiredText(input.category, 'Category');
      const imagePath = normalizeImagePath(input.imagePath);
      const location = Object.fromEntries(
        locationFields.map((field) => [
          field,
          normalizeOptionalText(getLocationInputValue(input, field), field),
        ]),
      );
      const status = normalizeStatus(input.status);
      const createdAt = new Date().toISOString();
      return createAssetTransaction({
        assetId,
        category,
        imagePath,
        zone: location.zone,
        aisle: location.aisle,
        rack: location.rack,
        shelfBin: location.shelf_bin,
        status,
        createdAt,
        updatedAt: createdAt,
        changedBy: input.changedBy,
      });
    },

    getAllAssets(pagination) {
      if (pagination === undefined) {
        return getAllAssets.all();
      }

      const { limit, offset } = pagination;
      if (!Number.isSafeInteger(limit) || limit < 1) {
        throw new TypeError('Pagination limit must be a positive integer.');
      }
      if (!Number.isSafeInteger(offset) || offset < 0) {
        throw new TypeError('Pagination offset must be a non-negative integer.');
      }

      return getPaginatedAssets.all(limit, offset);
    },

    getAssetCount() {
      return countAssets.get().total;
    },

    getDashboardSummary({ startOfDay, endOfDay }) {
      return getDashboardSummary.get(startOfDay, endOfDay);
    },

    getAssetById(id) {
      return getAssetById.get(normalizeDatabaseId(id));
    },

    getAssetByImagePath(imagePath) {
      return getAssetByImagePath.get(imagePath);
    },

    getAssetMovementHistory(id) {
      return getMovementHistory.all(normalizeDatabaseId(id));
    },

    searchAssetsByAssetId(searchText) {
      const query = normalizeRequiredText(searchText, 'Asset ID search');
      const escapedQuery = query.replace(/[\\%_]/g, '\\$&');
      return connection
        .prepare(
          `SELECT ${assetColumns} FROM assets
           WHERE asset_id LIKE ? COLLATE NOCASE ESCAPE '\\'
           ORDER BY created_at DESC, id DESC`,
        )
        .all(`%${escapedQuery}%`);
    },

    deleteAssetById(id) {
      return deleteAssetById.run(normalizeDatabaseId(id)).changes > 0;
    },

    updateAsset(id, input) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new TypeError('Asset data must be an object.');
      }
      if (
        Object.hasOwn(input, 'created_at') ||
        Object.hasOwn(input, 'createdAt') ||
        Object.hasOwn(input, 'updated_at') ||
        Object.hasOwn(input, 'updatedAt')
      ) {
        throw new TypeError('Asset timestamps are generated by the server.');
      }
      return updateAssetTransaction(normalizeDatabaseId(id), input);
    },

    restoreAsset(asset, movementHistory = []) {
      restoreAssetTransaction(asset, movementHistory);
      return true;
    },

    restoreAssetSnapshot(asset, movementHistory = []) {
      return restoreAssetSnapshotTransaction(asset, movementHistory);
    },
  };
}
