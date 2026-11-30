export function createIdempotencyKey(scope: string): string {
  return `${scope}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function idempotencyHeaders(key: string): HeadersInit {
  return { "Idempotency-Key": key };
}
