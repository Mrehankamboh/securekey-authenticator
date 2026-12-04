import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Dashboard } from '@/dashboard/Dashboard'
import '@/styles/globals.css'
import { installGlassPointer } from '@/utils/glass-pointer'

const root = document.getElementById('root')
if (!root) throw new Error('Dashboard root is missing.')

installGlassPointer()

createRoot(root).render(
  <StrictMode>
    <Dashboard />
  </StrictMode>,
)
