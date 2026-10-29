/** Empty, unavailable and non-finite API values must never become zero. */
export function chartNumber(
  value: string | number | null | undefined,
): number | null {
  if (value == null || (typeof value === 'string' && value.trim() === ''))
    return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}
