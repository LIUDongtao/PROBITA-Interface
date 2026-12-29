import { useState, type FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, FlaskConical, LockKeyhole, Mail } from 'lucide-react'
import Brand from '../components/Brand'
import { demo } from '../mocks/account'
import s from './Login.module.css'

export default function Login({ login }: { login: (email: string, password: string) => boolean }) {
  const [visible, show] = useState(false)
  const [error, setError] = useState('')
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const email = form.elements.namedItem('email') as HTMLInputElement
    const password = form.elements.namedItem('password') as HTMLInputElement
    if (!email.value) setError('Saisissez votre adresse e-mail.')
    else if (!email.validity.valid) setError('Adresse e-mail invalide.')
    else if (!password.value) setError('Saisissez votre mot de passe.')
    else if (!login(email.value.trim(), password.value)) setError('Adresse e-mail ou mot de passe incorrect.')
  }
  return <main className={s.screen}>
    <section className={s.hero}>
      <Brand />
      <div className={s.intro}>
        <small>ANALYSE &amp; PILOTAGE</small>
        <h1>Module Commerce<br/><span>&amp; Stratégie Commerciale</span></h1>
        <svg viewBox="0 0 560 235" aria-hidden="true">
          <defs>
            <pattern id="grid" width="56" height="44" patternUnits="userSpaceOnUse"><path d="M56 0H0V44" fill="none" stroke="#ffffff30"/></pattern>
            <linearGradient id="area" x2="0" y2="1"><stop stopColor="#30ceb4" stopOpacity=".32"/><stop offset="1" stopColor="#30ceb4" stopOpacity="0"/></linearGradient>
          </defs>
          <rect width="560" height="221" fill="url(#grid)"/>
          <path d="M0 183L80 146 160 161 240 96 320 117 400 65 480 78 555 16V220H0Z" fill="url(#area)"/>
          <path d="M0 209L80 186 160 190 240 155 320 170 400 122 480 140 555 94" fill="none" stroke="#89aabe" strokeWidth="2" strokeDasharray="6 6"/>
          <g stroke="#48d6bf" strokeWidth="3" fill="#123249">
            <path d="M0 183L80 146 160 161 240 96 320 117 400 65 480 78 555 16" fill="none"/>
            {[[80,146],[160,161],[240,96],[320,117],[400,65],[480,78],[555,16]].map(([x,y])=><circle key={x} cx={x} cy={y} r="5"/>)}
          </g>
        </svg>
      </div>
      <footer>ESIGELEC  /  PING 31bis  ·  Groupe 2</footer>
    </section>
    <div className={s.panel}>
      <form onSubmit={submit} noValidate onChange={()=>setError('')}>
        <h2>Connexion</h2>
        <p>Accédez à votre espace d’analyse commerciale.</p>
        <label htmlFor="email">Adresse e-mail</label>
        <div className={s.field}><Mail/><input id="email" name="email" type="email" autoComplete="username" placeholder="nom@entreprise.fr" required/></div>
        <label htmlFor="password">Mot de passe</label>
        <div className={s.field}><LockKeyhole/><input id="password" name="password" autoComplete="current-password" type={visible?'text':'password'} placeholder="••••••••" required/>
          <button type="button" aria-label={visible?'Masquer le mot de passe':'Afficher le mot de passe'} onClick={()=>show(!visible)}>{visible?<EyeOff/>:<Eye/>}</button>
        </div>
        {error && <div role="alert">{error}</div>}
        <button className={s.submit}>Se connecter <ArrowRight/></button>
        <aside><strong><FlaskConical/>Compte de démonstration</strong>
          <div>Adresse e-mail <b>{demo.email}</b></div>
          <div>Mot de passe <b>{demo.password}</b></div>
          <small>Authentification simulée en local · Données fictives</small>
        </aside>
      </form>
    </div>
  </main>
}

