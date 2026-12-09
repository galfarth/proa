export type Metrics = { MAE: number; RMSE: number; MAPE: number; R2: number | null; rows: number }

export type SurveyRoute = {
  route_id: string
  origin_id: string
  origin_city: string
  origin_state: string
  destination_city: string
  destination_state: string
  reference_month: string
  target_month: string
  reference_available_at: string
  last_price_brl_t: number
  reported_distance_km: number
  observations: number
  source_url: string
  source_page: number
}

export type MarketOverview = {
  status: 'READY' | 'UNAVAILABLE'
  message: string
  model_version: string | null
  source: string | null
  selected_model: string | null
  reference_month: string | null
  target_month: string | null
  records: number
  supervised_samples?: number | null
  train_rows?: number | null
  test_months?: string[]
  historical_routes: number
  months: string[]
  models: Record<string, { validation: Metrics; test: Metrics }>
  limitations: string[]
  estimates: { route: SurveyRoute; price_brl_t: number }[]
}

export type HistoryRouteOption = {
  route_id: string
  origin_city: string
  origin_state: string
  destination_city: string
  destination_state: string
  observations: number
  first_month: string
  last_month: string
  last_price_brl_t: number
  covered: boolean
  backtested: boolean
}

export type HistoryRoutes = {
  status: 'READY' | 'UNAVAILABLE'
  message: string
  reference_month: string | null
  test_months: string[]
  routes: HistoryRouteOption[]
}

export type RouteHistoryData = {
  status: 'READY'
  route: Pick<HistoryRouteOption, 'route_id' | 'origin_city' | 'origin_state' | 'destination_city' | 'destination_state'> & { reported_distance_km: number }
  series: { month: string; price_brl_t: number; source_url: string; source_page: number }[]
  stats: { last_month: string; last_price_brl_t: number; change_1m_pct: number | null; change_12m_pct: number | null; min_brl_t: number; max_brl_t: number; mean_last_12_brl_t: number }
  covered: boolean
  selected_model: string
  reference_month: string
  target_month: string
  test_months: string[]
  backtest: { month: string; actual: number; predictions: Record<string, number> }[]
  route_metrics: Record<string, { MAE: number; MAPE: number; rows: number }>
  overall_test: Record<string, Metrics>
}
