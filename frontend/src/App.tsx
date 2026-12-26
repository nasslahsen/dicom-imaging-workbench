import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useLanguage } from '@/i18n'
import Home from '@/routes/Home'
import Workspace from '@/routes/Workspace'

export default function App() {
  const language = useLanguage((s) => s.language)
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/workspace" element={<Workspace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
