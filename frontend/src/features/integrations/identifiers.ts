export function normalizePostalCode(value: string) { return value.trim().replaceAll('-', '') }
export function validPostalCode(value: string) { return /^[0-9]{8}$/.test(value) && value !== '00000000' }
export function normalizeCnpj(value: string) { return value.replace(/[./\s-]/g, '').toUpperCase() }
export function validCnpj(value: string) {
  if (!/^[A-Z0-9]{12}[0-9]{2}$/.test(value) || new Set(value).size === 1) return false
  let base = value.slice(0, 12)
  for (const weights of [[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]]) {
    const remainder = [...base].reduce((sum, char, index) => sum + (char.charCodeAt(0) - 48) * weights[index], 0) % 11
    base += String(remainder < 2 ? 0 : 11 - remainder)
  }
  return base === value
}
