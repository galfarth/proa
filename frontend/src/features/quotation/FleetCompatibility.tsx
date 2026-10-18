export type Compatibility = {
  status: 'COMPATIBLE' | 'PARTIAL' | 'INCOMPATIBLE'
  checks: { code: string; status: 'PASS' | 'UNKNOWN' | 'FAIL'; message: string; expected: string | null; actual: string | null }[]
  requires_acknowledgment: boolean
  limitation: string
}
export function FleetCompatibility({ assessment }: { assessment?: Compatibility | null }) {
  if (!assessment) return null
  const labels = { COMPATIBLE: 'Compatível com os requisitos verificados', PARTIAL: 'Compatibilidade parcial — conferir restrições', INCOMPATIBLE: 'Incompatível com a operação' }
  return <section className="quote-info" aria-label="Compatibilidade da frota"><strong>{labels[assessment.status]}</strong><ul>{assessment.checks.map(check => <li key={check.code}>{check.status === 'PASS' ? 'Verificado' : check.status === 'FAIL' ? 'Incompatível' : 'A conferir'}: {check.message}{check.expected != null && !check.code.includes('TYPE') && check.code !== 'IMPLEMENT' && <> — exigido {check.expected}; informado {check.actual ?? 'não disponível'}</>}</li>)}</ul><p className="quote-caption">{assessment.limitation}</p></section>
}
