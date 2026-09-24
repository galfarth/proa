import type { DashboardRole } from '../../../layouts/app/navigation'
import type { DashboardFixture, Metric } from '../types'

const shipperMetrics: Metric[] = [
  { label: 'Demandas abertas', value: '18', detail: '5 em cotação', tone: 'neutral' },
  { label: 'Valor contratado', value: 'R$ 426 mil', detail: '−4,8% vs. alvo', tone: 'info' },
  { label: 'Faturas em auditoria', value: '7', detail: 'R$ 96,4 mil', tone: 'success' },
  { label: 'Pendências críticas', value: '3', detail: '2 vencem hoje', tone: 'warning' },
]
const carrierMetrics: Metric[] = [
  { label: 'Oportunidades abertas', value: '12', detail: '4 aderentes ao seu perfil', tone: 'neutral' },
  { label: 'Propostas enviadas', value: '8', detail: '3 aguardando decisão', tone: 'info' },
  { label: 'Contratos ativos', value: '6', detail: 'R$ 184 mil contratados', tone: 'success' },
  { label: 'Pendências', value: '2', detail: '1 vence hoje', tone: 'warning' },
]
// Temporary, explicitly demonstrative scenarios. Not a live aggregate or prediction.
function scenario(base: Metric[], values: [string, string, string, string], details: [string, string, string, string]): Metric[] {
  return base.map((metric, index) => ({ ...metric, value: values[index], detail: details[index] }))
}
const routes = [
  { route: 'São Francisco do Sul/SC → Campo Verde/MT', cargo: '96 t • KCL', ageDays: 1 },
  { route: 'Paranaguá/PR → Uberaba/MG', cargo: '72 t • Ureia', ageDays: 4 },
  { route: 'Santos/SP → Campinas/SP', cargo: '48 t • Fertilizante', ageDays: 12 },
  { route: 'Itajaí/SC → Curitiba/PR', cargo: '32 t • Granel', ageDays: 22 },
]
export const dashboards: Record<DashboardRole, DashboardFixture> = {
  SHIPPER: {
    title: 'Visão operacional', subtitle: 'Acompanhe custos, decisões e exceções que exigem atenção.', action: 'Nova demanda',
    listTitle: 'Demandas em andamento', listSubtitle: 'Priorize pelo prazo de decisão e risco operacional.', listLink: 'Ver todas as demandas',
    prioritiesTitle: 'Atenção agora',
    metrics: {
      30: shipperMetrics,
      7: scenario(shipperMetrics, ['6', 'R$ 118 mil', '2', '1'], ['2 em cotação', '−2,1% vs. alvo', 'R$ 24 mil', '1 vence hoje']),
      90: scenario(shipperMetrics, ['24', 'R$ 980 mil', '9', '4'], ['7 em cotação', '−3,4% vs. alvo', 'R$ 121 mil', '2 vencem hoje']),
    },
    operations: [
      { ...routes[0], id: 'DEM-2026-184', status: '4 propostas', deadline: 'Decisão hoje', highlighted: true },
      { ...routes[1], id: 'DEM-2026-183', status: 'Em cotação', deadline: '6h restantes' },
      { ...routes[2], id: 'DEM-2026-181', status: 'Contratada', deadline: 'TransRápido' },
      { ...routes[3], id: 'DEM-2026-178', status: 'Rascunho', deadline: 'Atualizada ontem' },
    ],
    priorities: [
      { title: 'Auditar FAT-2026-088', description: 'Divergência de R$ 1.840', badge: 'Alta', urgent: true },
      { title: 'Responder DEM-2026-184', description: '4 propostas recebidas', badge: 'Hoje' },
      { title: 'CT-e sem vínculo', description: 'Documento 412609...', badge: 'Fiscal' },
    ],
    insight: { label: 'INSIGHT PREDITIVO', title: 'SC → MT com pressão de alta', lines: ['Faixa estimada R$ 520–575/t • confiança 82%', 'Disponibilidade regional caiu 11% na semana.'], link: 'Abrir análise completa' },
  },
  CARRIER: {
    title: 'Painel da transportadora', subtitle: 'Acompanhe oportunidades, propostas, contratos e documentos em um só lugar.', action: 'Ver oportunidades',
    listTitle: 'Oportunidades recomendadas', listSubtitle: 'Priorizadas por rota, capacidade, histórico e aderência operacional.', listLink: 'Ver todas as oportunidades',
    prioritiesTitle: 'Próximas ações',
    metrics: {
      30: carrierMetrics,
      7: scenario(carrierMetrics, ['5', '3', '2', '1'], ['2 aderentes ao seu perfil', '1 aguardando decisão', 'R$ 62 mil contratados', '1 vence hoje']),
      90: scenario(carrierMetrics, ['20', '18', '9', '3'], ['6 aderentes ao seu perfil', '5 aguardando decisão', 'R$ 320 mil contratados', '1 vence hoje']),
    },
    operations: [
      { ...routes[0], id: 'BID-2026-184', status: 'Alta aderência', deadline: 'Encerra hoje', highlighted: true },
      { ...routes[1], id: 'BID-2026-183', status: 'Boa aderência', deadline: '6h restantes' },
      { ...routes[2], id: 'BID-2026-181', status: 'Convite direto', deadline: 'Amanhã' },
      { ...routes[3], id: 'BID-2026-178', status: 'Nova', deadline: '2 dias' },
    ],
    priorities: [
      { title: 'Enviar proposta BID-2026-184', description: 'Faixa sugerida: R$ 525–570/t', badge: 'Alta', urgent: true },
      { title: 'Assinar CTR-2026-092', description: 'Prazo hoje às 16h', badge: 'Hoje' },
      { title: 'Documento pendente', description: 'CT-e 352609...', badge: 'Fiscal' },
    ],
    insight: { label: 'INSIGHT DE MERCADO', title: 'SC → MT: demanda acima da média', lines: ['Fretes aceitos na rota subiram 6,8% na semana.', 'Disponibilidade de veículos segue restrita.'], link: 'Abrir inteligência de mercado' },
  },
}
