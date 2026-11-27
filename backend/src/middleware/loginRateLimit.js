import { HttpError } from '../utils/httpError.js';

const maximumTrackedAddresses = 5000;

export function createLoginRateLimit({
  limit = 10,
  windowMs = 15 * 60 * 1000,
  now = Date.now,
} = {}) {
  const attemptsByAddress = new Map();
  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(windowMs) || windowMs < 1) {
    throw new TypeError('Login rate limit and window must be positive integers.');
  }

  return (request, response, next) => {
    const currentTime = now();
    for (const [address, entry] of attemptsByAddress) {
      if (entry.resetAt <= currentTime) {
        attemptsByAddress.delete(address);
      }
    }

    const address = request.ip || request.socket.remoteAddress || 'unknown';
    let entry = attemptsByAddress.get(address);
    if (!entry || entry.resetAt <= currentTime) {
      entry = { count: 0, resetAt: currentTime + windowMs };
      attemptsByAddress.set(address, entry);
    }

    if (entry.count >= limit) {
      response.setHeader('Retry-After', String(Math.ceil((entry.resetAt - currentTime) / 1000)));
      next(new HttpError(429, 'Too many sign-in attempts. Try again later.'));
      return;
    }

    entry.count += 1;
    if (attemptsByAddress.size > maximumTrackedAddresses) {
      const oldestAddress = attemptsByAddress.keys().next().value;
      attemptsByAddress.delete(oldestAddress);
    }
    next();
  };
}
