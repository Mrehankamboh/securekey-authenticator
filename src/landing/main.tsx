import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'framer-motion'
import { LandingPage } from '@/landing/LandingPage'
import '@/landing/landing.css'

const root = document.getElementById('root')
if (!root) throw new Error('Landing root is missing.')

createRoot(root).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <LandingPage />
    </MotionConfig>
  </StrictMode>,
)
