import React, { useEffect, useState } from 'react'
import axios from 'axios'
import Graph from './Graph'

const API = import.meta.env.VITE_API || 'http://localhost:4000'

export default function App() {
  const [people, setPeople] = useState([])
  const [selected, setSelected] = useState('')
  const [recs, setRecs] = useState([])
  const [ratings, setRatings] = useState([])
  const [loadingPeople, setLoadingPeople] = useState(true)
  const [loadingRecs, setLoadingRecs] = useState(false)
  const [peopleError, setPeopleError] = useState('')
  const [recsError, setRecsError] = useState('')

  useEffect(() => {
    axios.get(`${API}/people`)
      .then(r => {
        setPeople(r.data)
        setPeopleError('')
      })
      .catch(() => {
        setPeople([])
        setPeopleError('Unable to load people. Check that the backend and database are running.')
      })
      .finally(() => setLoadingPeople(false))
  }, [])

  useEffect(() => {
    if (!selected) {
      setRecs([])
      setRatings([])
      setRecsError('')
      return
    }

    setLoadingRecs(true)
    setRecsError('')
    axios.get(`${API}/recommendations/${encodeURIComponent(selected)}`)
      .then(r => setRecs(r.data))
      .catch(() => {
        setRecs([])
        setRecsError('Unable to load recommendations right now.')
      })
      .finally(()=>setLoadingRecs(false))

    axios.get(`${API}/person/${encodeURIComponent(selected)}/ratings`)
      .then(r => setRatings(r.data))
      .catch(()=>setRatings([]))
  }, [selected])

  return (
    <div className="container">
      <h1>Movie Explorer</h1>

      <div className="top-row">
        <div className="graph-panel">
          <div className="panel-title">Graph View</div>
          <Graph api={API} />
        </div>

        <aside className="side-panel">
          <div className="panel-title">Controls</div>
          <div className="card">
            <div className="muted">Select person:</div>
            {loadingPeople ? <div className="muted">Loading...</div> : (
              <div className="controls">
                <select value={selected} onChange={(e)=>setSelected(e.target.value)}>
                  <option value="">-- choose --</option>
                  {people.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            )}
            {peopleError ? <div className="error-text">{peopleError}</div> : null}
          </div>

          <div className="card">
            <div className="panel-title">Ratings</div>
            {ratings.length ? (
              <ul className="ratings-list">
                {ratings.map((r,i) => (
                  <li key={i}>{r.movie.title} - score: {r.score}</li>
                ))}
              </ul>
            ) : <div className="muted">No ratings selected</div>}
          </div>

          <div className="card">
            <div className="panel-title">Recommendations</div>
            {loadingRecs ? <div className="muted">Loading...</div> : (
              recsError ? <div className="error-text">{recsError}</div> : (
              recs.length ? (
                <ul className="recs-list">
                  {recs.map((r,i) => (
                    <li key={i}>{r.title} - score: {r.score}</li>
                  ))}
                </ul>
              ) : <div className="muted">No recommendations (select a person)</div>
              )
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}
