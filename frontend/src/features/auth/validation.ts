export function validateEmail(value: string): string | undefined {
  if (!value.trim()) return 'Informe seu e-mail.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'Informe um e-mail válido.'
}

export function validatePassword(value: string): string | undefined {
  if (value.length < 8 || !/\p{L}/u.test(value) || !/[0-9]/.test(value)) {
    return 'Use pelo menos 8 caracteres, combinando letras e números.'
  }
}

export function formatCpf(value: string): string {
  return value.replace(/\D/g, '').slice(0, 11)
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3}\.\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3}\.\d{3}\.\d{3})(\d)/, '$1-$2')
}
