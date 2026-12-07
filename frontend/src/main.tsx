import { createRoot } from 'react-dom/client'
import { createClient } from '@supabase/supabase-js'
import { App } from './auth/App'
import './style.css'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const root = createRoot(document.getElementById('root')!)
if (url && key) {
  root.render(<App client={createClient(url, key)} />)
} else {
  root.render(<main><h1>Đặt vé sự kiện</h1><p role="alert">Chưa cấu hình kết nối đăng nhập.</p></main>)
}
