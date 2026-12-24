import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './theme/theme.css'
import './theme/arsenal.css'
import './theme/dashboard.css'
import './theme/calm.css'
import './theme/crm.css'
import './theme/frame.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
