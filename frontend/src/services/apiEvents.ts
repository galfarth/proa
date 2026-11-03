// Only successful domain writes invalidate in-memory reads. Never store payloads
// or credentials in this event bus, persistent storage, or the CDN cache.
export const apiEvents = new EventTarget()
export const API_MUTATION_EVENT = 'mutation'
