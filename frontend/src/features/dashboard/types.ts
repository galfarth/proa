export type Period = 7 | 30 | 90
export type KpiTone = 'neutral' | 'info' | 'success' | 'warning'
export type Metric = { label: string; value: string; detail: string; tone: KpiTone }
export type LiveMetric = Metric & { key: string; summary: string; href: string }
export type Operation = { id: string; route: string; cargo: string; status: string; deadline: string; ageDays: number; highlighted?: boolean }
export type OperationRow = { id: string; route: string; cargo: string; status: string; date: string; deadline?: string }
export type Priority = { title: string; description: string; badge: string; urgent?: boolean }
export type DashboardFixture = {
  title: string; subtitle: string; action: string; listTitle: string; listSubtitle: string; listLink: string
  prioritiesTitle: string; metrics: Record<Period, Metric[]>; operations: Operation[]; priorities: Priority[]
  insight: { label: string; title: string; lines: string[]; link: string }
}
