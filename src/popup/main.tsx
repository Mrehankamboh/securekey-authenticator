import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Popup } from '@/popup/Popup'
import '@/styles/globals.css'
import { installGlassPointer } from '@/utils/glass-pointer'
import { installFrameGuard } from '@/popup/frame-guard'

const root = document.getElementById('root')
if (!root) throw new Error('Popup root is missing.')

void mountPopup(root)

async function mountPopup(root: HTMLElement) {
  const opened = await popupClaimed()
  if (!opened) {
    root.replaceChildren(closedNote())
    return
  }
  installFrameGuard()
  installGlassPointer()
  createRoot(root).render(
    <StrictMode>
      <Popup />
    </StrictMode>,
  )
}

async function popupClaimed() {
  if (window.parent === window) return true
  const nonce = new URLSearchParams(location.search).get('open')
  if (!nonce) return false
  try {
    const reply: unknown = await chrome.runtime.sendMessage({ type: 'POPUP_CLAIM', nonce })
    return typeof reply === 'object' && reply !== null && 'ok' in reply && reply.ok === true
  } catch {
    return false
  }
}

function closedNote() {
  const note = document.createElement('p')
  note.textContent = 'Open SecureKey from the toolbar.'
  note.style.margin = '24px'
  note.style.font = '13px/1.4 Segoe UI, system-ui, sans-serif'
  return note
}
