import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { auth } from './services/auth'
import { pages } from './routes/navigation'
import Login from './pages/Login'
import Content from './pages/Content'
import AppLayout from './layouts/AppLayout'
import './App.css'

export default function App() {
  const [active, setActive] = useState(auth.active)
  function login(email: string, password: string) {
    const ok = auth.login(email, password)
    setActive(ok)
    return ok
  }
  function logout() {
    auth.logout()
    setActive(false)
  }
  return <BrowserRouter><Routes>
    <Route path="/connexion" element={active ? <Navigate to="/" replace/> : <Login login={login}/>}/>
    <Route element={active ? <AppLayout logout={logout}/> : <Navigate to="/connexion" replace/>}>
      {pages.map(page => <Route key={page.path} path={page.path} element={<Content page={page}/>}/>)}
    </Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes></BrowserRouter>
}
