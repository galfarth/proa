import { MaterialField } from '../../components/forms/MaterialField'
import { labels } from './format'
import type { ReactNode, InputHTMLAttributes } from 'react'
import { Link } from 'react-router'
import { Badge as StatusBadge } from '../../components/ui/Badge'
export { PageHeader as Heading } from '../../components/layout/PageHeader'
export { ResourceState as State } from '../../components/feedback/ResourceState'
export function Badge({ status }: { status: string }) { return <StatusBadge status={status}>{labels[status] ?? status}</StatusBadge> }
export function Field({ label, children, error, helper, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; children?: ReactNode; error?: string; helper?: string }) { return <MaterialField label={label} error={error} helper={helper} className="quote-field">{children ?? <input {...props} />}</MaterialField> }
export function Steps({ current, labels: steps = ['Operação', 'Condições comerciais', 'Transportadoras'], onChange }: { current: number; labels?: string[]; onChange?: (step: number) => void }) { return <ol className="quote-steps" aria-label="Etapas da criação da demanda">{steps.map((label, i) => <li className={i === current ? 'active' : i < current ? 'done' : ''} aria-current={i === current ? 'step' : undefined} key={label}><button type="button" disabled={i >= current || !onChange} onClick={() => onChange?.(i)} aria-label={`${i + 1} ${label}${i < current ? ', voltar para etapa' : ''}`}><span>{i < current ? '✓' : i + 1}</span>{label}</button></li>)}</ol> }
export function Back({ to }: { to: string }) { return <Link className="quote-link" to={to}>Voltar</Link> }
