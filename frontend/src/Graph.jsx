import React, { useEffect, useRef, useState } from 'react'
import cytoscape from 'cytoscape'

function buildOverviewElements(data) {
  const elements = []
  for (const node of data.nodes) {
    const label = node.props.title || node.props.name || (node.labels && node.labels[0]) || String(node.id)
    elements.push({
      data: {
        id: String(node.id),
        label,
        props: node.props,
        labels: node.labels || [],
        summary: node.labels?.includes('Person')
          ? `${label} is a person in the sample network.`
          : `${label} is a movie in the sample network.`
      },
      classes: (node.labels || []).join(' ')
    })
  }

  for (const rel of data.rels) {
    elements.push({
      data: {
        id: String(rel.id),
        source: String(rel.source),
        target: String(rel.target),
        label: rel.type
      }
    })
  }

  return elements
}

function buildFocusedElements(selected, ratings, paths) {
  const nodeMap = new Map()
  const edgeMap = new Map()

  nodeMap.set(`person:${selected}`, {
    data: {
      id: `person:${selected}`,
      label: selected,
      labels: ['Person'],
      summary: `${selected} is the selected viewer. Every recommendation path starts here.`,
      props: { role: 'selected person' }
    },
    classes: 'Person Selected'
  })

  for (const rating of ratings) {
    const movieId = `movie:${rating.movie.title}`
    nodeMap.set(movieId, {
      data: {
        id: movieId,
        label: rating.movie.title,
        labels: ['Movie', 'SeenMovie'],
        props: rating.movie,
        summary: `${selected} already rated ${rating.movie.title} with a score of ${rating.score}.`
      },
      classes: 'Movie SeenMovie'
    })
    edgeMap.set(`rated:${selected}:${rating.movie.title}`, {
      data: {
        id: `rated:${selected}:${rating.movie.title}`,
        source: `person:${selected}`,
        target: movieId,
        label: `rated ${rating.score}`
      }
    })
  }

  for (const path of paths) {
    const similarId = `person:${path.similarPerson}`
    const sharedId = `movie:${path.sharedMovie}`
    const recommendationId = `movie:${path.recommendation}`

    if (!nodeMap.has(sharedId)) {
      nodeMap.set(sharedId, {
        data: {
          id: sharedId,
          label: path.sharedMovie,
          labels: ['Movie', 'SeenMovie'],
          props: { title: path.sharedMovie },
          summary: `${path.sharedMovie} is the bridge movie linking ${selected} with ${path.similarPerson}.`
        },
        classes: 'Movie SeenMovie'
      })
    }

    nodeMap.set(similarId, {
      data: {
        id: similarId,
        label: path.similarPerson,
        labels: ['Person', 'SimilarPerson'],
        props: { role: 'similar viewer' },
        summary: `${path.similarPerson} overlaps with ${selected} through ${path.sharedMovie}.`
      },
      classes: 'Person SimilarPerson'
    })

    if (!nodeMap.has(recommendationId)) {
      nodeMap.set(recommendationId, {
        data: {
          id: recommendationId,
          label: path.recommendation,
          labels: ['Movie', 'RecommendedMovie'],
          props: { title: path.recommendation, score: path.recommendationScore },
          summary: `${path.recommendation} is recommended because nearby viewers rated it highly.`
        },
        classes: 'Movie RecommendedMovie'
      })
    }

    edgeMap.set(`shared:${path.similarPerson}:${path.sharedMovie}`, {
      data: {
        id: `shared:${path.similarPerson}:${path.sharedMovie}`,
        source: similarId,
        target: sharedId,
        label: `rated ${path.sharedMovieScore}`
      }
    })

    edgeMap.set(`rec:${path.similarPerson}:${path.recommendation}`, {
      data: {
        id: `rec:${path.similarPerson}:${path.recommendation}`,
        source: similarId,
        target: recommendationId,
        label: `rated ${path.recommendationScore}`
      }
    })
  }

  return [...nodeMap.values(), ...edgeMap.values()]
}

export default function Graph({ api = 'http://localhost:4000', selected, ratings, paths, loading, onNodeSelect }) {
  const ref = useRef(null)
  const cyRef = useRef(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let mounted = true
    setError('')

    const renderGraph = (elements, focused) => {
      if (!ref.current) return
      if (cyRef.current) cyRef.current.destroy()

      cyRef.current = cytoscape({
        container: ref.current,
        elements,
        style: [
          {
            selector: 'node',
            style: {
              'label': 'data(label)',
              'color': '#f8fafc',
              'font-size': 12,
              'font-weight': 700,
              'text-wrap': 'wrap',
              'text-max-width': 90,
              'text-valign': 'center',
              'text-halign': 'center',
              'border-width': 2,
              'border-color': '#ffffff',
              'text-outline-color': '#17324d',
              'text-outline-width': 2
            }
          },
          {
            selector: 'node.Person',
            style: {
              'background-color': '#1d4ed8',
              'width': 72,
              'height': 72
            }
          },
          {
            selector: 'node.Movie',
            style: {
              'background-color': '#15803d',
              'shape': 'round-rectangle',
              'width': 118,
              'height': 56,
              'padding': 8
            }
          },
          {
            selector: 'node.Selected',
            style: {
              'background-color': '#0f172a',
              'border-color': '#fbbf24',
              'border-width': 4,
              'width': 88,
              'height': 88
            }
          },
          {
            selector: 'node.SimilarPerson',
            style: {
              'background-color': '#2563eb'
            }
          },
          {
            selector: 'node.RecommendedMovie',
            style: {
              'background-color': '#dc2626',
              'border-color': '#fecaca'
            }
          },
          {
            selector: 'edge',
            style: {
              'curve-style': 'bezier',
              'width': 3,
              'line-color': '#94a3b8',
              'target-arrow-color': '#94a3b8',
              'target-arrow-shape': 'triangle',
              'label': 'data(label)',
              'font-size': 10,
              'color': '#475569',
              'text-background-color': '#ffffff',
              'text-background-opacity': 0.9,
              'text-background-padding': 2
            }
          }
        ],
        layout: focused
          ? { name: 'breadthfirst', directed: true, roots: [`person:${selected}`], spacingFactor: 1.2, padding: 28 }
          : { name: 'cose', idealEdgeLength: 140, nodeOverlap: 10, padding: 30 }
      })

      cyRef.current.on('tap', 'node', (evt) => {
        const data = evt.target.data()
        if (onNodeSelect) {
          onNodeSelect({
            label: data.label,
            labels: data.labels,
            props: data.props,
            summary: data.summary
          })
        }
      })

      if (focused && onNodeSelect) {
        onNodeSelect({
          label: selected,
          labels: ['Person'],
          props: { role: 'selected person' },
          summary: `${selected} is the center of this recommendation graph.`
        })
      }
    }

    if (selected) {
      renderGraph(buildFocusedElements(selected, ratings, paths), true)
      return () => {
        mounted = false
        if (cyRef.current) cyRef.current.destroy()
      }
    }

    fetch(`${api}/graph`)
      .then((response) => response.json())
      .then((data) => {
        if (!mounted) return
        renderGraph(buildOverviewElements(data), false)
      })
      .catch((err) => {
        console.error('Graph load error', err)
        setError('Unable to load the graph overview.')
      })

    return () => {
      mounted = false
      if (cyRef.current) cyRef.current.destroy()
    }
  }, [api, onNodeSelect, paths, ratings, selected])

  return (
    <div className="graph-frame">
      <div ref={ref} className="graph-box" />
      <div className="info-box">
        {loading
          ? 'Loading recommendation paths...'
          : selected
            ? 'Read left to right: selected person -> shared movie -> similar viewer -> recommended movie.'
            : 'Overview mode: choose a person to switch from the full graph to a guided recommendation story.'}
      </div>
      {error ? <div className="error-text graph-error">{error}</div> : null}
    </div>
  )
}
