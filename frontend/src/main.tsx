import '@fontsource-variable/source-sans-3/wght.css'
import '@fontsource/jetbrains-mono/400.css'
import 'katex/dist/katex.min.css'
import './index.css'

import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { IN_BROWSER } from './browser'

// The version without a server answers its own requests, so that part must be ready first.
if (IN_BROWSER) await (await import('./browser/start')).start()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>
)
