export function shouldRetryHeadWithGet(status) {
  return status === 405 || status === 404;
}