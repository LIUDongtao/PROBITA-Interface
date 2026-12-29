import { SyncSettings } from './pages/Sync'
import CommerceHistory from './pages/CommerceHistory'
import { readRun } from './services/commerce'
import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { auth } from './services/auth'
import { pages } from './routes/navigation'
import Login from './pages/Login'
import Content from './pages/Content'
import AppLayout from './layouts/AppLayout'
import CommerceImport from './pages/CommerceImport'
import CommerceResults from './pages/CommerceResults'
import CommerceOpportunity from './pages/CommerceOpportunity'
import type { Feedback } from './pages/CommerceOpportunity'
import type { CommerceRun } from './types/commerce'
import './App.css'
import './Commerce.css'

export default function App() {
  const [active, setActive] = useState(auth.active)
  const [run, setRun] = useState<CommerceRun | null>(null)
  const [feedback, setFeedback] = useState<Record<string, Feedback>>({})
  const [restore] = useState(() => active && sessionStorage.getItem('commerce.id'))
  const [loading, setLoading] = useState(!!restore)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!restore) return
    let mounted = true
    readRun(restore).then(value => {
      if (mounted) setRun(value)
    }).catch(e => {
      if (mounted) setError(e.message)
    }).finally(() => {
      if (mounted) setLoading(false)
    })
    return () => { mounted = false }
  }, [restore])
  function loadRun(next: CommerceRun) {
    setError('')
    if (next.mode === 'fichier' && !next.report.rejet) sessionStorage.setItem('commerce.id', next.id)
    else sessionStorage.removeItem('commerce.id')
    setRun(next)
    setFeedback({})
  }
  function login(email: string, password: string) {
    const ok = auth.login(email, password)
    setActive(ok)
    return ok
  }
  function logout() {
    auth.logout()
    sessionStorage.removeItem('commerce.id')
    setError('')
    setRun(null)
    setFeedback({})
    setActive(false)
  }
  if (loading) return <p role="status">Récupération du rapport…</p>
  return <BrowserRouter><Routes>
    <Route path="/connexion" element={active ? <Navigate to="/" replace/> : <Login login={login}/>}/>
    <Route element={active ? <AppLayout logout={logout} error={error}/> : <Navigate to="/connexion" replace/>}>
      {pages.map(page => {
        let element = <Content page={page}/>
        if (page.path === '/parametres') element = <SyncSettings/>
        if (page.path === '/historique') element = <CommerceHistory onRun={loadRun}/>
        if (page.path === '/importation') element = <CommerceImport run={run} onRun={loadRun}/>
        if (page.path === '/resultat' || page.path === '/opportunites') {
          element = <CommerceResults key={page.path + run?.id} run={run} opportunities={page.path === '/opportunites'}/>
        }
        return <Route key={page.path} path={page.path} element={element}/>
      })}
      <Route path="/opportunites/:runId/:position" element={<CommerceOpportunity onRun={loadRun} run={run} feedback={feedback}
        onFeedback={(key, value) => setFeedback(previous => ({ ...previous, [key]: value }))}/>}/>
    </Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes></BrowserRouter>
}
