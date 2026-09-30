export const labels: Record<string, string> = { DRAFT: 'Rascunho', QUOTATION: 'Em cotação', DECISION: 'Cotação encerrada', OPEN: 'Aberta', CLOSED: 'Encerrada', SUBMITTED: 'Enviada' }
export function dateLabel(value?: string | null) { return value ? new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString('pt-BR') : '—' }
export function money(value?: string | null) { return value ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value)) : '—' }
export function quantity(value: string | number) { return Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 3 }) }
