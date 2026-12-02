/** Days left until a Bid deadline, in the user's calendar (not 24h blocks). */
export function daysUntil(deadline: string, today = new Date()) {
  const end = new Date(deadline)
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const day = new Date(end.getFullYear(), end.getMonth(), end.getDate())
  return Math.round((day.getTime() - start.getTime()) / 86_400_000)
}

export function deadlineHint(deadline: string, today = new Date()): { label: string; tone: 'urgent' | 'soon' | 'ok' | 'closed' } {
  if (new Date(deadline).getTime() <= today.getTime()) return { label: 'Prazo encerrado', tone: 'closed' }
  const days = daysUntil(deadline, today)
  if (days <= 0) return { label: 'Encerra hoje', tone: 'urgent' }
  if (days === 1) return { label: 'Encerra amanhã', tone: 'urgent' }
  return { label: `Encerra em ${days} dias`, tone: days <= 3 ? 'soon' : 'ok' }
}
