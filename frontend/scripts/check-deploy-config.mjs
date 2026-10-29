// Netlify build guard: public client configuration only. Never print values.
const required = ['VITE_API_BASE_URL', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']
for (const key of required) {
  if (!process.env[key]?.trim()) throw new Error(`Configure ${key} no ambiente de build do Netlify.`)
}
for (const key of ['VITE_API_BASE_URL', 'VITE_SUPABASE_URL']) {
  const url = new URL(process.env[key])
  if (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error(`${key} precisa apontar para HTTPS público, sem credenciais na URL.`)
  }
}
const publicKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!publicKey.startsWith('sb_publishable_')) {
  let role
  try { role = JSON.parse(Buffer.from(publicKey.split('.')[1], 'base64url').toString()).role } catch { /* Invalid legacy JWT. */ }
  if (role !== 'anon') throw new Error('Use somente a chave publicável/anon no frontend.')
}
console.log('Configuração pública do frontend validada; API e Auth têm destinos HTTPS.')
