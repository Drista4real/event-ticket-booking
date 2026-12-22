import { createRoot } from 'react-dom/client'
import { createClient } from '@supabase/supabase-js'
import { adminHref } from './admin/adminRoutes'
import { App } from './auth/App'
import { initializeTheme } from './ThemeButton'
import '@fontsource/be-vietnam-pro/400.css'
import '@fontsource/be-vietnam-pro/500.css'
import '@fontsource/be-vietnam-pro/600.css'
import '@fontsource/be-vietnam-pro/700.css'
import '@fontsource/be-vietnam-pro/800.css'
import './style.css'
import './gplus.css'
import './theme.css'

initializeTheme()
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const root = createRoot(document.getElementById('root')!)
const callback = new URLSearchParams(window.location.hash.slice(1))
if (callback.has('error') || callback.has('error_code')) {
  window.history.replaceState(null, '', '/#/auth-error')
}
if (window.location.pathname === '/admin') window.history.replaceState(null, '', '/' + adminHref)
if (url && key) {
  root.render(<App client={createClient(url, key)} />)
} else {
  root.render(<main><h1>VéPop · Đặt vé sự kiện</h1><p role="alert">Chưa cấu hình kết nối đăng nhập.</p></main>)
}
