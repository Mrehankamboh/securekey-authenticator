import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Popup } from '@/popup/Popup'
import '@/styles/globals.css'

const root = document.getElementById('root')
if (!root) throw new Error('Popup root is missing.')

createRoot(root).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
)
