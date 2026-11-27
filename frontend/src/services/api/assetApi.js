import apiClient, { API_ORIGIN } from './client.js';

function readData(response) {
  const body = response.data;
  if (!body?.success || !Object.hasOwn(body, 'data')) {
    throw new Error('The server returned an unexpected response.');
  }
  return body.data;
}

export async function checkApiHealth({ signal } = {}) {
  const response = await apiClient.get('/health', { signal });
  const data = readData(response);
  if (data.status !== 'ok') {
    throw new Error('The API health check returned an unexpected status.');
  }
  return data;
}

export async function fetchDashboardSummary({ signal } = {}) {
  const response = await apiClient.get('/dashboard/summary', { signal });
  const summary = readData(response);
  if (
    !Number.isSafeInteger(summary.totalAssets) ||
    !Number.isSafeInteger(summary.assetsAddedToday) ||
    !Number.isSafeInteger(summary.categoryCount) ||
    typeof summary.timeZone !== 'string'
  ) {
    throw new Error('The server returned an unexpected dashboard summary.');
  }
  return summary;
}

export async function fetchAssets({ page = 1, limit = 20, signal } = {}) {
  const response = await apiClient.get('/assets', {
    params: { page, limit },
    signal,
  });
  return readData(response);
}

export async function searchAssets(assetId, { signal } = {}) {
  const response = await apiClient.get('/assets/search', {
    params: { assetId },
    signal,
  });
  return readData(response);
}

export async function fetchAsset(id, { signal } = {}) {
  const response = await apiClient.get(`/assets/${encodeURIComponent(id)}`, { signal });
  return readData(response);
}

function createAssetFormData(asset) {
  const formData = new FormData();
  for (const field of ['assetId', 'category', 'zone', 'aisle', 'rack', 'shelfBin', 'status']) {
    if (asset[field] !== undefined && asset[field] !== null) {
      formData.append(field, asset[field]);
    }
  }
  if (asset.image) {
    formData.append('image', asset.image);
  }
  return formData;
}

export async function createAsset(asset, { signal } = {}) {
  const formData = createAssetFormData(asset);

  const response = await apiClient.post('/assets', formData, { signal });
  return readData(response);
}

export async function updateAsset(id, asset, { signal } = {}) {
  const response = await apiClient.patch(
    `/assets/${encodeURIComponent(id)}`,
    createAssetFormData(asset),
    { signal },
  );
  return readData(response);
}

export async function fetchAssetMovementHistory(id, { signal } = {}) {
  const response = await apiClient.get(
    `/assets/${encodeURIComponent(id)}/movements`,
    { signal },
  );
  const history = readData(response);
  if (!Array.isArray(history)) {
    throw new Error('The server returned an unexpected movement history.');
  }
  return history;
}

export async function downloadAssetsCsv({ signal } = {}) {
  const response = await apiClient.get('/assets/export', {
    responseType: 'blob',
    signal,
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `warehouse-assets-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function deleteAsset(id, { signal } = {}) {
  const response = await apiClient.delete(`/assets/${encodeURIComponent(id)}`, { signal });
  return readData(response);
}

export function getAssetImageUrl(imagePath) {
  if (typeof imagePath !== 'string' || !imagePath.startsWith('/uploads/')) {
    return null;
  }

  try {
    const imageUrl = new URL(imagePath, API_ORIGIN);
    if (
      imageUrl.origin !== API_ORIGIN ||
      !/^\/uploads\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|jpeg|png|webp)$/i.test(
        imageUrl.pathname,
      )
    ) {
      return null;
    }
    return imageUrl.href;
  } catch {
    return null;
  }
}

export function getApiErrorMessage(error, { notFoundMessage = 'The requested record was not found.' } = {}) {
  if (!error?.response) {
    if (error?.isAxiosError || error?.request || error?.code === 'ERR_NETWORK') {
      return 'Could not connect to the warehouse server. Check the connection and try again.';
    }
    return 'The warehouse server returned an unexpected response. Please try again.';
  }

  const { status, data } = error.response;
  if (status === 400) {
    return data?.message || 'Some of the submitted information is invalid. Check the fields and try again.';
  }
  if (status === 404) {
    return notFoundMessage;
  }
  if (status === 401) {
    return 'Your operator session has expired. Sign in again to continue.';
  }
  if (status === 409) {
    return 'That Asset ID is already registered. Use a unique Asset ID.';
  }
  if (status === 413) {
    return 'The photograph is too large. Choose an image no larger than 5 MB.';
  }
  if (status >= 500) {
    return 'The warehouse server encountered an error. Please try again later.';
  }
  return 'The request could not be completed. Please try again.';
}
