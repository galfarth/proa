import { Button } from '../../components/ui/Button'
import { KpiCard } from '../dashboard/components/KpiCard'
import { useResource } from '../quotation/api'
import { State } from '../quotation/ui'

type Summary = {
 companies:{active:number;inactive:number};users:{active:number;inactive:number};
 profiles:Record<string,number>;recorded_events:Record<string,number>;
 event_period_days:number;limitations:string[]
}
export function AdminSummary(){
 const data=useResource<Summary>('/admin/analytics')
 if(data.loading||data.error)return <State loading={data.loading} error={data.error} retry={data.reload}/>
 const report=data.data
 if(!report?.companies)return null
 return <section aria-label="Resumo administrativo"><div className="quote-actions"><h2>Visão administrativa</h2><Button variant="outline" onClick={data.reload}>Atualizar indicadores</Button></div><div className="dashboard-metrics">{[
 ['Empresas ativas',report.companies.active],['Empresas inativas',report.companies.inactive],['Usuários ativos',report.users.active],['Usuários inativos',report.users.inactive],
 ].map(([label,value])=><KpiCard key={String(label)} metric={{label:String(label),value:String(value),detail:'Cadastros atuais',tone:'info'}}/>)}</div><details className="quote-panel"><summary>Perfis e eventos registrados</summary><div className="quote-grid"><section><h3>Usuários por perfil</h3><dl>{Object.entries(report.profiles).map(([profile,total])=><div key={profile}><dt>{({SHIPPER:'Embarcador',CARRIER:'Transportadora',ADMIN:'Administrador'} as Record<string,string>)[profile]??profile}</dt><dd>{total}</dd></div>)}</dl></section><section><h3>Eventos nos últimos {report.event_period_days} dias</h3>{Object.keys(report.recorded_events).length?<dl>{Object.entries(report.recorded_events).map(([resource,total])=><div key={resource}><dt>{resource}</dt><dd>{total}</dd></div>)}</dl>:<p>Nenhum evento registrado no período.</p>}</section></div><ul>{report.limitations.map(text=><li key={text}>{text}</li>)}</ul></details></section>
}
