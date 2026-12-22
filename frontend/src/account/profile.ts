import type { User } from '@supabase/supabase-js'

export function profileOf(user: User) {
  function field(key: string) {
    const value: unknown = user.user_metadata?.[key]
    return typeof value === 'string' ? value.trim() : ''
  }
  return { full_name: field('full_name'), contact_phone: field('contact_phone'), city: field('city') }
}

export function displayName(user: User) {
  return profileOf(user).full_name || user.email?.split('@')[0] || 'Người dùng'
}

export function initials(user: User) {
  const names = displayName(user).split(/\s+/).slice(-2)
  return names
    .map((part) => Array.from(part)[0])
    .join('')
    .toLocaleUpperCase('vi')
}

export function validPhone(phone: string) {
  return !phone || (/^\+?[\d ().-]+$/.test(phone) && /^\d{8,15}$/.test(phone.replace(/\D/g, '')))
}
