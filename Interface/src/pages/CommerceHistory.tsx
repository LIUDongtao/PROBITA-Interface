import { Storage } from './Sync'
import { refresh } from '../services/sync'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { historyRows, readRun, type HistoryRow } from '../services/commerce'
import type { CommerceRun } from '../types/commerce'

export default function CommerceHistory({ onRun }: { onRun: (run: CommerceRun) => void }) {
  const [rows, setRows] = useState<HistoryRow[]>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  useEffect(() => {
    void refresh()
    historyRows().then(setRows).catch(e => setError(e.message))
  }, [])

  async function open(id: string) {
    setBusy(true)
    setError('')
    try {
      onRun(await readRun(id))
      navigate('/resultat')
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return <section className="commerce">
    <small>Analyse réelle · Base locale</small>
    <h2>Historique des analyses</h2>
    {error && <p className="commerce-error" role="alert">{error}</p>}
    {!rows && !error && <p role="status">Chargement…</p>}
    {rows && (rows.length === 0 ? <p>Aucune analyse enregistrée.</p> :
      <article className="card table"><table>
        <caption>Les 500 derniers imports au maximum</caption>
        <thead><tr><th>Date</th><th>Fichier</th><th>Qualité</th><th>Stockage</th><th>Rapport</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.batch_id}>
          <td>{new Date(row.created_at).toLocaleString('fr-FR')}</td><td>{row.fichier}</td>
          <td>{row.dq === null ? '—' : row.dq + ' %'}</td>
          <td>{row.analysis_id && <Storage compact id={row.analysis_id}/>}</td>
          <td>{row.analysis_id ? <button className="commerce-button" disabled={busy}
            onClick={() => void open(row.analysis_id!)}>Ouvrir #{row.analysis_id}</button> : row.status}</td>
        </tr>)}</tbody>
      </table></article>)}
  </section>
}
