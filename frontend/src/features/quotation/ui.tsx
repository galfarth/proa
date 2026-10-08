import { MaterialField } from '../../components/forms/MaterialField'
import { labels } from './format'
import type { ReactNode, InputHTMLAttributes } from 'react'
import { Link } from 'react-router'
import { Badge as StatusBadge } from '../../components/ui/Badge'
export { PageHeader as Heading } from '../../components/layout/PageHeader'
export { ResourceState as State } from '../../components/feedback/ResourceState'
export function Badge({ status }: { status: string }) { return <StatusBadge status={status}>{labels[status] ?? status}</StatusBadge> }
export function Field({ label, children, error, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; children?: ReactNode; error?: string }) { return <MaterialField label={label} error={error} className="quote-field">{children ?? <input {...props} />}</MaterialField> }
export function Steps({ current, labels: steps = ['Operação', 'Condições comerciais', 'Transportadoras'] }: { current: number; labels?: string[] }) { return <ol className="quote-steps">{steps.map((label, i) => <li className={i === current ? 'active' : i < current ? 'done' : ''} aria-current={i === current ? 'step' : undefined} key={label}><span>{i + 1}</span>{label}</li>)}</ol> }
export function Back({ to }: { to: string }) { return <Link className="quote-link" to={to}>Voltar</Link> }
