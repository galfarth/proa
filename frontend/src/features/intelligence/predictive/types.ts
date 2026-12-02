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
  historical_routes: number
  months: string[]
  models: Record<string, { validation: Metrics; test: Metrics }>
  limitations: string[]
  estimates: { route: SurveyRoute; price_brl_t: number }[]
}
