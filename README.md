# CognoDB Movie Explorer

This project is a take-home assignment demo: a small movie recommendation explorer backed by CognoDB (Neo4j-compatible graph DB).

Stack: Node.js (Express) backend, React (Vite) frontend.

Features

- Seeded graph with people, movies, ratings, and friend relationships.
- Person-based movie recommendations using a multi-hop Cypher query.
- Interactive graph visualisation powered by Cytoscape.
- Ratings and recommendations panel for quick exploration.

Quick start

- Copy `backend/.env.example` to `backend/.env` and fill `COGNODB_URI` and `COGNODB_PASSWORD`.

Security note: this repository must not contain live credentials. If you accidentally committed secrets, rotate them immediately in the CognoDB console and remove the files from the repository (this project includes `.gitignore` and `.env.example` files to guide you).
- Install and seed the backend, then start the server:

```bash
cd backend
npm install
npm run seed
npm start
```

- Run the frontend:

```bash
cd frontend
npm install
npm run dev
```

Main Cypher queries used

- Seed clears DB and creates sample nodes (see `backend/seed.js`).
- List people: `MATCH (p:Person) RETURN p.name as name`.
- Person ratings: `MATCH (p:Person {name:$name})-[r:RATED]->(m:Movie) RETURN m, r.score as score`.
- Recommendations (multi-hop, excluding movies the selected person already rated):

```
MATCH (p:Person {name:$name})
OPTIONAL MATCH (p)-[:RATED]->(seen:Movie)
WITH p, collect(DISTINCT seen) as seenMovies
MATCH (p)-[:RATED]->(:Movie)<-[:RATED]-(other:Person)-[:RATED]->(rec:Movie)
WHERE NOT rec IN seenMovies
RETURN rec, count(DISTINCT other) as score
ORDER BY score DESC
LIMIT $limit
```

Why a graph database?

This use case focuses on relationships between people and movies (ratings). Traversals that follow patterns of "people who rated X also rated Y" are natural in a graph model and can be expressed concisely in Cypher. A relational schema requires more joins and less intuitive traversal queries.

**Data model diagram**

```mermaid
graph TD
	Person--"RATED"-->Movie
	Person--"FRIEND"-->Person
```

Checklist for assignment

- **Seed script**: `backend/seed.js` creates sample nodes and relationships and is parameterised via the driver.
- **Cypher queries**: examples and primary queries are in the README and implemented in `backend/index.js` (see `/recommendations/:name` and `/graph`).
- **UI**: `frontend` contains a React app that visualises the graph and exposes person-based recommendations, ratings, and graph node details.
- **Env**: `backend/.env.example` and `frontend/.env.example` (create `frontend/.env` with `VITE_API`) guide credentials and connection.
- **Deployment**: instructions for running locally are above; you can host the frontend on Vercel/Netlify and backend on any Node host; keep Cognodb instance running.


