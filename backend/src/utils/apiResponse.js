export function successResponse(message, data) {
  return {
    success: true,
    message,
    data,
  };
}

export function errorResponse(message, details) {
  return {
    success: false,
    message,
    ...(details ? { details } : {}),
  };
}
