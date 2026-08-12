import React, { useEffect, useRef } from 'react'
import cytoscape from 'cytoscape'

export default function Graph({ api = 'http://localhost:4000' }) {
  const ref = useRef(null)
  const cyRef = useRef(null)

  useEffect(() => {
    let mounted = true
    fetch(`${api}/graph`).then(r => r.json()).then(data => {
      if (!mounted) return
      const elements = []
      for (const n of data.nodes) {
        const label = n.props.title || n.props.name || (n.labels && n.labels[0]) || String(n.id)
        elements.push({
          data: { id: String(n.id), label, props: n.props, labels: n.labels || [] },
          classes: (n.labels || []).join(' ')
        })
      }
      for (const e of data.rels) elements.push({ data: { id: String(e.id), source: String(e.source), target: String(e.target), label: e.type } })

      cyRef.current = cytoscape({
        container: ref.current,
        elements,
        style: [
          { selector: 'node', style: { 'label': 'data(label)', 'background-color': '#1976d2', 'color':'#fff', 'text-valign':'center', 'text-halign':'center', 'width': 52, 'height':52, 'font-size':12 } },
          { selector: 'node.Movie', style: { 'background-color': '#2e7d32' } },
          { selector: 'node.Person', style: { 'background-color': '#1976d2' } },
          { selector: 'edge', style: { 'curve-style': 'bezier', 'target-arrow-shape': 'triangle', 'label':'data(label)', 'font-size':10, 'line-color':'#999', 'target-arrow-color':'#777' } }
        ],
        layout: { name: 'cose', idealEdgeLength: 120, nodeOverlap: 24 }
      })

      cyRef.current.on('tap', 'node', (evt) => {
        const d = evt.target.data()
        const infoEl = document.getElementById('graph-info')
        if (infoEl) {
          const labels = Array.isArray(d.labels) && d.labels.length ? ` [${d.labels.join(', ')}]` : ''
          const props = d.props ? `\n${JSON.stringify(d.props, null, 2)}` : ''
          infoEl.innerText = `Node: ${d.label}${labels} (id=${d.id})${props}`
        }
      })
    }).catch(err => {
      console.error('Graph load error', err)
      const infoEl = document.getElementById('graph-info')
      if (infoEl) infoEl.innerText = 'Failed to load graph.'
    })
    return () => { mounted = false; if (cyRef.current) cyRef.current.destroy() }
  }, [api])

  return (
    <div>
      <div ref={ref} className="graph-box" />
      <div id="graph-info" className="info-box muted">Click a node to see details here.</div>
    </div>
  )
}
