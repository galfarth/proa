import { MaterialField } from '../../components/forms/MaterialField'
import { labels } from './format'
import type { ReactNode, InputHTMLAttributes } from 'react'
import { Link } from 'react-router'
import { Button } from '../../components/ui/Button'
export function Badge({ status }: { status: string }) { return <span className={`quote-badge quote-badge--${status.toLowerCase()}`}>{labels[status] ?? status}</span> }
export function Field({ label, children, error, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; children?: ReactNode; error?: string }) { return <MaterialField label={label} error={error} className="quote-field">{children ?? <input {...props} />}</MaterialField> }
export function State({ loading, error, retry, children }: { loading?: boolean; error?: string; retry?: () => void; children?: ReactNode }) { return <div className="quote-state" role={error ? 'alert' : 'status'}>{loading ? 'Carregando…' : error ?? children}{error && retry && <Button variant="outline" onClick={retry}>Tentar novamente</Button>}</div> }
export function Heading({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) { return <header className="quote-heading"><div><h1>{title}</h1><p>{subtitle}</p></div><div className="quote-actions">{children}</div></header> }
export function Steps({ current, labels: steps = ['Operação', 'Condições comerciais', 'Transportadoras'] }: { current: number; labels?: string[] }) { return <ol className="quote-steps">{steps.map((label, i) => <li className={i === current ? 'active' : i < current ? 'done' : ''} aria-current={i === current ? 'step' : undefined} key={label}><span>{i + 1}</span>{label}</li>)}</ol> }
export function Back({ to }: { to: string }) { return <Link className="quote-link" to={to}>Voltar</Link> }
