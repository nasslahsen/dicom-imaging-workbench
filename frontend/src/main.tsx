import '@fontsource-variable/source-sans-3/wght.css'
import '@fontsource/jetbrains-mono/400.css'
import 'katex/dist/katex.min.css'
import './index.css'

import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { IN_BROWSER } from './browser'
import { StartFailed } from './components/StartFailed'

// The version without a server answers its own requests, so that part must be ready first.
let started = true
if (IN_BROWSER) {
  try {
    await (await import('./browser/start')).start()
  } catch (error) {
    console.error(error)
    started = false
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {started ? (
      <BrowserRouter>
        <App />
      </BrowserRouter>
    ) : (
      <StartFailed />
    )}
  </React.StrictMode>
)
