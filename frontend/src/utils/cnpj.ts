/** Formats a 14-digit CNPJ for display; other values are returned unchanged. */
export const cnpjLabel = (value: string) => value.length === 14 ? value.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5') : value
