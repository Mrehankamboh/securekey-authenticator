import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Dashboard } from '@/dashboard/Dashboard'
import '@/styles/globals.css'

const root = document.getElementById('root')
if (!root) throw new Error('Dashboard root is missing.')

createRoot(root).render(
  <StrictMode>
    <Dashboard />
  </StrictMode>,
)
