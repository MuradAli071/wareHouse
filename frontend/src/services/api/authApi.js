import apiClient from './client.js';

function readOperator(response) {
  const body = response.data;
  if (!body?.success || typeof body.data?.operator?.username !== 'string') {
    throw new Error('The server returned an unexpected authentication response.');
  }
  return body.data.operator;
}

export async function getCurrentOperator({ signal } = {}) {
  const response = await apiClient.get('/auth/session', { signal });
  return readOperator(response);
}

export async function loginOperator(credentials, { signal } = {}) {
  const response = await apiClient.post('/auth/login', credentials, { signal });
  return readOperator(response);
}

export async function logoutOperator({ signal } = {}) {
  const response = await apiClient.post('/auth/logout', undefined, { signal });
  if (!response.data?.success || response.data.data?.signedOut !== true) {
    throw new Error('The server did not confirm sign out.');
  }
}
