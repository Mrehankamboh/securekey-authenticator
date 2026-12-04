import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Popup } from '@/popup/Popup'
import '@/styles/globals.css'
import { installGlassPointer } from '@/utils/glass-pointer'

const root = document.getElementById('root')
if (!root) throw new Error('Popup root is missing.')

installGlassPointer()

createRoot(root).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
)
