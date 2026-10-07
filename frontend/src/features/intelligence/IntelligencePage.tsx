import { useState } from 'react'
import { NavLink } from 'react-router'
import { Button } from '../../components/ui/Button'
import { SearchableSelect } from '../master-data/SearchableSelect'
import type { MasterDataRecord, MasterDataResource } from '../master-data/types'
import { useOrganization } from '../organization/useOrganization'
import { Field, Heading } from '../quotation/ui'
import { quantity } from '../quotation/format'
import '../quotation/quotation.css'
import './intelligence.css'

type Selection = 'origin' | 'destination' | 'product' | 'vehicle' | 'route'
const catalogs: [Selection, MasterDataResource, string][] = [
  ['route', 'routes', 'Rota cadastrada (opcional)'],
  ['origin', 'locations', 'Origem'], ['destination', 'locations', 'Destino'],
  ['product', 'products', 'Produto'], ['vehicle', 'vehicle-types', 'Tipo de veículo'],
]
export function IntelligencePage({ floor = false }: { floor?: boolean }) {
  const org = useOrganization()
  return <IntelligenceForm key={`${floor}:${org.scopeKey}`} floor={floor} companyId={org.activeCompany?.id} companyName={org.activeCompany?.name} />
}
function IntelligenceForm({ floor, companyId, companyName }: { floor: boolean; companyId?: string; companyName?: string }) {
  const [selected, setSelected] = useState<Partial<Record<Selection, MasterDataRecord>>>({})
  const [volume, setVolume] = useState(''), [date, setDate] = useState('')
  const [distance, setDistance] = useState(''), [axles, setAxles] = useState('')
  const [review, setReview] = useState(false)
  function select(key: Selection, row: MasterDataRecord | null) {
    setReview(false)
    setSelected(previous => ({ ...previous, [key]: row ?? undefined, ...(key === 'route' && row ? { origin: row.origin_location, destination: row.destination_location } : {}) }))
    if (key === 'route') setDistance(row?.distance_km == null ? '' : String(row.distance_km))
  }
  return <section className="quote-page intelligence-page">
    <Heading title={floor ? 'Simulador de Piso Mínimo ANTT' : 'Análise preditiva de fretes'} subtitle={floor ? 'Referência regulatória, separada da estimativa de mercado.' : 'Informe a operação para preparar uma estimativa de frete de mercado.'} />
    <nav className="intelligence-tabs" aria-label="Ferramentas de inteligência">
      <NavLink to="/app/intelligence/predictions">Análise preditiva</NavLink>
      <NavLink to="/app/intelligence/antt">Piso Mínimo ANTT</NavLink>
    </nav>
    <div className="intelligence-grid">
      <form className="quote-panel" onSubmit={event => { event.preventDefault(); setReview(true) }} onChange={() => setReview(false)}>
        <h2>Informações da carga e da rota</h2>
        <p className="quote-caption">{companyName ?? 'Selecione uma empresa na barra superior.'}</p>
        <div className="quote-grid">
          {catalogs.map(([key, resource, label]) => <SearchableSelect key={key} resource={resource} label={label} companyId={companyId} value={selected[key]?.id ?? ''} required={key !== 'route'} onChange={row => select(key, row)} />)}
          <Field label="Volume (t)" type="number" min="0.001" step="0.001" required value={volume} onChange={event => setVolume(event.target.value)} />
          <Field label="Data prevista" type="date" required value={date} onChange={event => setDate(event.target.value)} />
          {floor && <><Field label="Distância (km)" type="number" min="0.1" step="0.1" required value={distance} onChange={event => setDistance(event.target.value)} /><Field label="Número de eixos" type="number" min="2" max="20" step="1" required value={axles} onChange={event => setAxles(event.target.value)} /></>}
        </div>
        <div className="quote-actions intelligence-actions"><Button type="submit" disabled={!companyId}>Revisar parâmetros</Button></div>
      </form>
      <aside className="quote-panel intelligence-result" aria-live="polite">
        <h2>{floor ? 'Piso regulatório' : 'Previsão de mercado'}</h2>
        <div className="quote-info"><strong>{floor ? 'Cálculo indisponível' : 'Previsão indisponível'}</strong><p>{floor ? 'A tabela de coeficientes e as regras de cálculo ainda não foram integradas. Nenhum piso será calculado com valores de exemplo.' : 'Ainda não há modelo treinado e validado disponível no PROA. O valor estimado e a faixa de preço serão exibidos após essa integração.'}</p></div>
        {review && <><h3>Parâmetros informados</h3><dl className="quote-facts">{[['Origem', selected.origin?.name], ['Destino', selected.destination?.name], ['Produto', selected.product?.name], ['Veículo', selected.vehicle?.name], ['Volume', `${quantity(volume)} t`], ['Data', date.split('-').reverse().join('/')], ...(floor ? [['Distância', `${quantity(distance)} km`], ['Eixos', axles]] : [])].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p className="quote-caption">Os parâmetros foram revisados nesta tela. Nenhum cálculo ou gravação foi realizado.</p></>}
        <h3>{floor ? 'Como interpretar' : 'Dados e metodologia'}</h3>
        <p>{floor ? 'O piso regulatório e o preço estimado de mercado têm finalidades diferentes. A tabela, sua vigência e os parâmetros aplicáveis devem acompanhar o resultado.' : 'Uma previsão exige histórico de fretes, preparação dos dados e avaliação do modelo. Não há índice de confiança ou economia estimada disponível nesta versão.'}</p>
      </aside>
    </div>
  </section>
}
