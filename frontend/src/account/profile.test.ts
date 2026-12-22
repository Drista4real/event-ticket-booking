import { describe, it, expect } from 'vitest'
import type { User } from '@supabase/supabase-js'
import { displayName, initials, profileOf, validPhone } from './profile'
import { accountHref, securityHref, savedHref, needsSignIn, signInReturnHref } from '../bookings/bookingLinks'

describe('customer account', () => {
  it('uses only editable profile fields, and falls back safely for invalid metadata', () => {
    const user = {
      email: 'linh@example.test',
      user_metadata: { full_name: {}, contact_phone: null, city: '  Đà Nẵng ', role: 'admin' },
    } as unknown as User
    expect(profileOf(user)).toEqual({ full_name: '', contact_phone: '', city: 'Đà Nẵng' })
    expect(displayName(user)).toBe('linh')
    expect(initials(user)).toBe('L')
    expect(initials({ ...user, user_metadata: { full_name: 'Nguyễn  Minh  Ánh' } })).toBe('MÁ')
  })
  it('allows optional international contact numbers, without accepting text as a number', () => {
    for (const phone of ['', '+84 912 345 678', '(028) 1234-5678']) expect(validPhone(phone)).toBe(true)
    for (const phone of ['1234567', '090a1234567', '0123456789012345']) expect(validPhone(phone)).toBe(false)
  })
  it('protects all account pages and keeps their destinations after sign-in', () => {
    for (const href of [accountHref, securityHref, savedHref]) {
      expect(needsSignIn(href)).toBe(true)
      expect(signInReturnHref(href)).toBe(href)
    }
  })
})
