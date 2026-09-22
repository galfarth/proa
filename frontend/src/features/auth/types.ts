export type ProfileType = 'SHIPPER' | 'CARRIER' | 'ADMIN'
export type UserProfile = {
  id: string
  auth_user_id: string
  email: string
  display_name: string
  profile_type: ProfileType
  is_active: boolean
}
export const profileRoutes: Record<ProfileType, string> = {
  SHIPPER: '/app', CARRIER: '/carrier', ADMIN: '/admin',
}

export function isUserProfile(value: unknown): value is UserProfile {
  if (typeof value !== 'object' || value === null) return false
  const profile = value as Record<string, unknown>
  return ['id', 'auth_user_id', 'email', 'display_name'].every(key => typeof profile[key] === 'string')
    && ['SHIPPER', 'CARRIER', 'ADMIN'].includes(String(profile.profile_type))
    && profile.is_active === true
}
