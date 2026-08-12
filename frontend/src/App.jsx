import React, { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import Graph from './Graph'

const API = import.meta.env.VITE_API || 'https://assessment-svq2.vercel.app'

function toTitleKey(value) {
  return (value || '').toLowerCase()
}

export default function App() {
  const [people, setPeople] = useState([])
  const [selected, setSelected] = useState('')
  const [recs, setRecs] = useState([])
  const [ratings, setRatings] = useState([])
  const [paths, setPaths] = useState([])
  const [topMovies, setTopMovies] = useState([])
  const [overview, setOverview] = useState({
    peopleCount: 0,
    ratingsCount: 0,
    pathCount: 0,
    topSuggestion: null
  })
  const [loadingPeople, setLoadingPeople] = useState(true)
  const [loadingDetails, setLoadingDetails] = useState(false)
  const [peopleError, setPeopleError] = useState('')
  const [detailsError, setDetailsError] = useState('')
  const [graphSelection, setGraphSelection] = useState(null)

  useEffect(() => {
    axios.get(`${API}/people`)
      .then(r => {
        setPeople(r.data)
        setPeopleError('')
        if (r.data.length) {
          setSelected((current) => current || r.data[0])
        }
      })
      .catch(() => {
        setPeople([])
        setPeopleError('Unable to load people. Check that the backend and database are running.')
      })
      .finally(() => setLoadingPeople(false))

    axios.get(`${API}/movies/top`)
      .then((response) => setTopMovies(response.data))
      .catch(() => setTopMovies([]))

    axios.get(`${API}/overview`)
      .then((response) => setOverview(response.data))
      .catch(() => setOverview({
        peopleCount: 0,
        ratingsCount: 0,
        pathCount: 0,
        topSuggestion: null
      }))
  }, [])

  useEffect(() => {
    if (!selected) {
      setRecs([])
      setRatings([])
      setPaths([])
      setDetailsError('')
      setGraphSelection(null)
      return
    }

    setLoadingDetails(true)
    setDetailsError('')
    setGraphSelection(null)

    Promise.all([
      axios.get(`${API}/recommendations/${encodeURIComponent(selected)}`),
      axios.get(`${API}/person/${encodeURIComponent(selected)}/ratings`),
      axios.get(`${API}/recommendations/${encodeURIComponent(selected)}/paths`)
    ])
      .then(([recsResponse, ratingsResponse, pathsResponse]) => {
        setRecs(recsResponse.data)
        setRatings(ratingsResponse.data)
        setPaths(pathsResponse.data)
      })
      .catch(() => {
        setRecs([])
        setRatings([])
        setPaths([])
        setDetailsError('Unable to load the recommendation story right now.')
      })
      .finally(() => setLoadingDetails(false))
  }, [selected])

  const highlightedRecommendation = recs[0]?.title || ''
  const overviewTopSuggestion = overview.topSuggestion
    ? `${overview.topSuggestion.title} for ${overview.topSuggestion.person}`
    : (topMovies[0] ? topMovies[0].title : 'Loading...')

  const explanationSteps = useMemo(() => {
    if (!selected || !paths.length) return []

    const seen = new Set()
    return paths.filter((path) => {
      const key = `${path.similarPerson}-${path.sharedMovie}-${path.recommendation}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    }).slice(0, 3)
  }, [paths, selected])

  const recommendationReasons = useMemo(() => {
    const reasonMap = new Map()
    for (const path of paths) {
      const key = toTitleKey(path.recommendation)
      if (!reasonMap.has(key)) reasonMap.set(key, [])
      reasonMap.get(key).push(path)
    }
    return reasonMap
  }, [paths])

  const primaryExample = useMemo(() => {
    if (!selected || !recs.length) return null
    const topRec = recs[0]
    const matchingPaths = (recommendationReasons.get(toTitleKey(topRec.title)) || []).slice(0, 3)
    return {
      recommendation: topRec,
      paths: matchingPaths
    }
  }, [recs, recommendationReasons, selected])

  return (
    <div className="page-shell">
      <div className="container app-shell">
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">CognoDB Graph Recommendation Demo</div>
            <h1>Movie discovery powered by relationships, not rows.</h1>
            <p className="hero-text">
              Pick a person and the graph will show what they rated, which people overlap with them,
              and how those relationship paths turn into recommendations.
            </p>
          </div>

          <div className="hero-panel">
            <div className="card spotlight-card">
              <div className="panel-kicker">Why a graph database?</div>
              <p>
                Recommendations come from paths like <strong>Carol - The Matrix - Alice - Inception</strong>.
                Following connections is the core query, which is exactly what graphs are built for.
              </p>
            </div>
          </div>
        </section>

        <section className="stats-strip">
          <div className="stat-card">
            <span className="stat-label">People</span>
            <strong>{selected ? people.length : overview.peopleCount || people.length}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Ratings in focus</span>
            <strong>{selected ? ratings.length : (overview.ratingsCount || 0)}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Recommendation paths</span>
            <strong>{selected ? paths.length : (overview.pathCount || 0)}</strong>
          </div>
          <div className="stat-card accent">
            <span className="stat-label">Top suggestion</span>
            <strong>
              {selected
                ? (highlightedRecommendation || 'None yet')
                : overviewTopSuggestion}
            </strong>
          </div>
        </section>

        <div className="dashboard">
          <section className="graph-panel">
            <div className="section-heading">
              <div>
                <div className="panel-kicker">Visual explanation</div>
                <h2>Recommendation graph</h2>
              </div>
              <div className="legend">
                <span className="legend-pill legend-person">Person</span>
                <span className="legend-pill legend-movie">Rated movie</span>
                <span className="legend-pill legend-rec">Recommended movie</span>
              </div>
            </div>

            <Graph
              api={API}
              selected={selected}
              ratings={ratings}
              paths={paths}
              loading={loadingDetails}
              onNodeSelect={setGraphSelection}
            />
          </section>

          <aside className="side-panel">
            <div className="card control-card">
              <div className="panel-kicker">Explore</div>
              <h2>Choose a viewer</h2>
              <p className="muted">The selected person becomes the center of the graph.</p>
              {loadingPeople ? <div className="muted">Loading people...</div> : (
                <div className="controls">
                  <select value={selected} onChange={(e) => setSelected(e.target.value)}>
                    <option value="">-- choose a person --</option>
                    {people.map((person) => <option key={person} value={person}>{person}</option>)}
                  </select>
                </div>
              )}
              {peopleError ? <div className="error-text">{peopleError}</div> : null}
              {detailsError ? <div className="error-text">{detailsError}</div> : null}
            </div>

            <div className="card explanation-card">
              <div className="panel-kicker">How to read this</div>
              {selected ? (
                <>
                  <p>
                    Start at <strong>{selected}</strong>, move to a movie they rated, jump to another person
                    who rated the same movie, then follow that person to a new movie.
                  </p>
                  {explanationSteps.length ? (
                    <ol className="path-list">
                      {explanationSteps.map((step, index) => (
                        <li key={`${step.similarPerson}-${step.sharedMovie}-${step.recommendation}`}>
                          <strong>Path {index + 1}:</strong> {selected} liked <strong>{step.sharedMovie}</strong>,
                          <strong> {step.similarPerson}</strong> also liked it, and then rated
                          <strong> {step.recommendation}</strong> highly.
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="muted">No multi-hop paths found for this person yet.</p>
                  )}
                </>
              ) : (
                <p className="muted">Choose a person to turn the graph into a recommendation story.</p>
              )}
            </div>

            <div className="card explanation-card">
              <div className="panel-kicker">Full example</div>
              <h2>{selected ? 'Why this movie is recommended' : 'Pick a viewer to see a full example'}</h2>
              {selected && primaryExample ? (
                <div className="detail-copy">
                  <p>
                    <strong>{primaryExample.recommendation.title}</strong> is the top recommendation for
                    <strong> {selected}</strong> because people with similar taste already watched it and rated it well.
                  </p>
                  <ul className="movie-list example-list">
                    {primaryExample.paths.map((path) => (
                      <li key={`${path.similarPerson}-${path.sharedMovie}-${path.recommendation}`}>
                        <div>
                          <span>{path.similarPerson} watched {path.recommendation}</span>
                          <small>
                            Shared taste through {path.sharedMovie}; recommendation score {path.recommendationScore}/5
                          </small>
                        </div>
                        <strong>{path.recommendationYear || ''}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="muted">After you choose a viewer, this panel will show who watched the recommended movie before.</p>
              )}
            </div>

            <div className="card detail-card">
              <div className="panel-kicker">Graph details</div>
              <h2>{graphSelection?.label || 'Nothing selected yet'}</h2>
              {graphSelection ? (
                <div className="detail-copy">
                  <p>{graphSelection.summary}</p>
                  {graphSelection.props?.year ? <p>Release year: {graphSelection.props.year}</p> : null}
                  {graphSelection.props?.score ? <p>Rating score: {graphSelection.props.score}</p> : null}
                </div>
              ) : (
                <p className="muted">Click a node in the graph to inspect how it fits into the story.</p>
              )}
            </div>

            <div className="card">
              <div className="panel-kicker">Ratings</div>
              <h2>{selected ? `${selected}'s watched movies` : 'Ratings will appear here'}</h2>
              {loadingDetails ? <div className="muted">Loading ratings...</div> : (
                ratings.length ? (
                  <ul className="movie-list">
                    {ratings.map((rating) => (
                      <li key={rating.movie.title}>
                        <span>{rating.movie.title}</span>
                        <strong>{rating.score}/5</strong>
                      </li>
                    ))}
                  </ul>
                ) : <div className="muted">Choose a person to see their ratings.</div>
              )}
            </div>

            <div className="card">
              <div className="panel-kicker">Recommendations</div>
              <h2>{selected ? 'What the graph suggests next' : 'Recommendations will appear here'}</h2>
              {loadingDetails ? <div className="muted">Loading recommendations...</div> : (
                recs.length ? (
                  <ul className="movie-list">
                    {recs.map((rec) => {
                      const reasons = recommendationReasons.get(toTitleKey(rec.title)) || []
                      return (
                        <li key={rec.title} className="recommendation-item">
                          <div>
                            <span>{rec.title}</span>
                            <small>
                              {reasons[0]
                                ? `Because ${reasons[0].similarPerson} overlaps on ${reasons[0].sharedMovie}`
                                : 'Suggested from nearby graph connections'}
                            </small>
                          </div>
                          <strong>{rec.score}</strong>
                        </li>
                      )
                    })}
                  </ul>
                ) : <div className="muted">No recommendations yet. Select a person to explore.</div>
              )}
            </div>

            <div className="card">
              <div className="panel-kicker">Top rated movies</div>
              <h2>What viewers love most overall</h2>
              {topMovies.length ? (
                <ul className="movie-list">
                  {topMovies.map((movie) => (
                    <li key={movie.title}>
                      <div>
                        <span>{movie.title}</span>
                        <small>
                          Watched by {movie.watchers.join(', ')}
                        </small>
                      </div>
                      <strong>{movie.avgScore}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="muted">Top rated movies will appear here when the database is available.</div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
