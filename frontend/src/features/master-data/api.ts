import { apiRequest, ApiError } from '../../services/api'
import type { MasterDataPageResult, MasterDataPayload, MasterDataRecord, MasterDataResource } from './types'

export type CatalogParams = Record<string, string | number | boolean | undefined | null>
function queryString(params: CatalogParams) {
  const result = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== null && value !== '') result.set(key, String(value)) })
  return result.toString()
}
export async function listCatalog(resource: MasterDataResource, params: CatalogParams, signal?: AbortSignal): Promise<MasterDataPageResult> {
  const response = await apiRequest(`/${resource}?${queryString(params)}`, { signal })
  return response.json() as Promise<MasterDataPageResult>
}
export async function getCatalogRecord(resource: MasterDataResource, id: string, params: CatalogParams, signal?: AbortSignal): Promise<MasterDataRecord> {
  const response = await apiRequest(`/${resource}/${encodeURIComponent(id)}?${queryString(params)}`, { signal })
  return response.json() as Promise<MasterDataRecord>
}
export async function getCompatiblePackagings(productId: string, companyId: string, signal?: AbortSignal): Promise<MasterDataRecord[]> {
  const response = await apiRequest(`/products/${encodeURIComponent(productId)}/packagings?${queryString({ company_id: companyId })}`, { signal })
  return response.json() as Promise<MasterDataRecord[]>
}
export async function saveCatalog(resource: MasterDataResource, payload: MasterDataPayload, id?: string): Promise<MasterDataRecord> {
  const response = await apiRequest(`/${resource}${id ? `/${encodeURIComponent(id)}` : ''}`, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
  return response.json() as Promise<MasterDataRecord>
}
export function catalogError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 409) return 'O cadastro já existe ou está em uso. Confira os dados antes de tentar novamente.'
    if (error.status === 403) return 'Você não tem permissão para acessar ou alterar este cadastro.'
    if (error.status === 404) return 'Cadastro não encontrado ou indisponível para sua empresa.'
    if (error.status === 422) return 'Confira os campos preenchidos e os vínculos selecionados.'
    if (error.status === 401) return 'Sua sessão expirou. Entre novamente.'
  }
  return 'Não foi possível acessar os cadastros. Tente novamente.'
}
