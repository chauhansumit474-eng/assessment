const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const neo4j = require('neo4j-driver');

dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
app.use(cors());
app.use(express.json());

const uri = process.env.COGNODB_URI;
const user = process.env.COGNODB_USER || 'cognodb';
const password = process.env.COGNODB_PASSWORD;

let driver;
if (!uri || !password) {
  console.error('Missing COGNODB_URI or COGNODB_PASSWORD in env');
} else {
  driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
}

function unbox(value) {
  if (value && typeof value.toNumber === 'function') return value.toNumber();
  if (Array.isArray(value)) return value.map(unbox);
  if (value && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value)) out[k] = unbox(value[k]);
    return out;
  }
  return value;
}

function parseLimit(value, fallback, max = 100) {
  const parsed = Number.parseInt(value ?? '', 10);
  if (Number.isNaN(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
}

app.get('/health', async (req, res) => {
  if (!driver) return res.status(503).json({ ok: false, error: 'No DB driver' });
  try {
    await driver.verifyConnectivity();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/movies', async (req, res) => {
  if (!driver) return res.status(503).json({ error: 'DB not configured' });
  const session = driver.session();
  try {
    const result = await session.run(
      'MATCH (m:Movie) RETURN m LIMIT $limit',
      { limit: parseLimit(req.query.limit, 25) }
    );
    const movies = result.records.map(r => unbox(r.get('m').properties));
    res.json(movies);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    await session.close();
  }
});

app.get('/people', async (req, res) => {
  if (!driver) return res.status(503).json({ error: 'DB not configured' });
  const session = driver.session();
  try {
    const result = await session.run(
      'MATCH (p:Person) RETURN p.name as name ORDER BY p.name LIMIT $limit',
      { limit: parseLimit(req.query.limit, 50) }
    );
    const people = result.records.map(r => r.get('name'));
    res.json(people);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    await session.close();
  }
});

app.get('/person/:name/ratings', async (req, res) => {
  if (!driver) return res.status(503).json({ error: 'DB not configured' });
  const session = driver.session();
  try {
    const name = req.params.name;
    const result = await session.run(
      'MATCH (p:Person {name:$name})-[r:RATED]->(m:Movie) RETURN m, r.score as score ORDER BY score DESC',
      { name }
    );
    const ratings = result.records.map(r => ({ movie: unbox(r.get('m').properties), score: unbox(r.get('score')) }));
    res.json(ratings);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    await session.close();
  }
});

app.get('/recommendations/:name', async (req, res) => {
  if (!driver) return res.status(503).json({ error: 'DB not configured' });
  const session = driver.session();
  try {
    const name = req.params.name;
    const limit = parseLimit(req.query.limit, 10, 25);
    const result = await session.run(
      `MATCH (p:Person {name:$name})
       OPTIONAL MATCH (p)-[:RATED]->(seen:Movie)
       WITH p, collect(DISTINCT seen) as seenMovies
       MATCH (p)-[:RATED]->(:Movie)<-[:RATED]-(other:Person)-[:RATED]->(rec:Movie)
       WHERE NOT rec IN seenMovies
       RETURN rec, count(DISTINCT other) as score
       ORDER BY score DESC
       LIMIT $limit`,
      { name, limit }
    );
    const recs = result.records.map(r => ({ ...unbox(r.get('rec').properties), score: unbox(r.get('score')) }));
    res.json(recs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    await session.close();
  }
});

app.get('/recommendations/:name/paths', async (req, res) => {
  if (!driver) return res.status(503).json({ error: 'DB not configured' });
  const session = driver.session();
  try {
    const name = req.params.name;
    const limit = parseLimit(req.query.limit, 12, 30);
    const result = await session.run(
      `MATCH (p:Person {name:$name})
       OPTIONAL MATCH (p)-[:RATED]->(seen:Movie)
       WITH p, collect(DISTINCT seen) as seenMovies
       MATCH (p)-[pr:RATED]->(shared:Movie)<-[sr:RATED]-(other:Person)
       WHERE other.name <> $name
       WITH p, seenMovies, other, collect(DISTINCT shared.title) as bridgeMovies,
            max(sr.score) as sharedMovieScore
       MATCH (other)-[rr:RATED]->(rec:Movie)
       WHERE NOT rec IN seenMovies
       RETURN coalesce(bridgeMovies[0], 'Shared taste') as sharedMovie,
              other.name as similarPerson,
              rec.title as recommendation,
              rec.year as recommendationYear,
              rr.score as recommendationScore,
              sharedMovieScore as sharedMovieScore,
              bridgeMovies
       ORDER BY recommendationScore DESC, sharedMovieScore DESC, similarPerson ASC, recommendation ASC
       LIMIT $limit`,
      { name, limit }
    );

    const paths = result.records.map((record) => ({
      sharedMovie: record.get('sharedMovie'),
      similarPerson: record.get('similarPerson'),
      recommendation: record.get('recommendation'),
      recommendationYear: unbox(record.get('recommendationYear')),
      recommendationScore: unbox(record.get('recommendationScore')),
      sharedMovieScore: unbox(record.get('sharedMovieScore')),
      bridgeMovies: unbox(record.get('bridgeMovies'))
    }));

    res.json(paths);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    await session.close();
  }
});

app.get('/movies/top', async (req, res) => {
  if (!driver) return res.status(503).json({ error: 'DB not configured' });
  const session = driver.session();
  try {
    const limit = parseLimit(req.query.limit, 6, 12);
    const result = await session.run(
      `MATCH (p:Person)-[r:RATED]->(m:Movie)
       WITH m, avg(r.score) as avgScore, count(r) as watcherCount, collect(p.name) as watchers
       RETURN m.title as title, m.year as year, round(avgScore * 10) / 10.0 as avgScore,
              watcherCount, watchers
       ORDER BY avgScore DESC, watcherCount DESC, title ASC
       LIMIT $limit`,
      { limit }
    );

    const movies = result.records.map((record) => ({
      title: record.get('title'),
      year: unbox(record.get('year')),
      avgScore: unbox(record.get('avgScore')),
      watcherCount: unbox(record.get('watcherCount')),
      watchers: unbox(record.get('watchers'))
    }));

    res.json(movies);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    await session.close();
  }
});

app.get('/overview', async (req, res) => {
  if (!driver) return res.status(503).json({ error: 'DB not configured' });
  const session = driver.session();
  try {
    const countsResult = await session.run(
      `MATCH (p:Person)
       OPTIONAL MATCH (p)-[r:RATED]->(:Movie)
       RETURN count(DISTINCT p) as peopleCount, count(r) as ratingsCount`
    );

    const pathsResult = await session.run(
      `MATCH (p:Person)-[:RATED]->(:Movie)<-[:RATED]-(other:Person)-[:RATED]->(rec:Movie)
       WHERE p.name <> other.name
         AND NOT (p)-[:RATED]->(rec)
       RETURN count(*) as pathCount`
    );

    const suggestionResult = await session.run(
      `MATCH (candidate:Person)
       OPTIONAL MATCH (candidate)-[:RATED]->(seen:Movie)
       WITH candidate, collect(DISTINCT seen) as seenMovies
       MATCH (candidate)-[:RATED]->(:Movie)<-[:RATED]-(other:Person)-[:RATED]->(rec:Movie)
       WHERE NOT rec IN seenMovies
       WITH candidate, rec, count(DISTINCT other) as score
       ORDER BY score DESC, rec.title ASC
       WITH candidate, collect({title: rec.title, score: score})[0] as best
       WHERE best IS NOT NULL
       RETURN candidate.name as person, best.title as title, best.score as score
       ORDER BY score DESC, person ASC
       LIMIT 1`
    );

    const counts = countsResult.records[0];
    const paths = pathsResult.records[0];
    const suggestion = suggestionResult.records[0];

    res.json({
      peopleCount: counts ? unbox(counts.get('peopleCount')) : 0,
      ratingsCount: counts ? unbox(counts.get('ratingsCount')) : 0,
      pathCount: paths ? unbox(paths.get('pathCount')) : 0,
      topSuggestion: suggestion
        ? {
            person: suggestion.get('person'),
            title: suggestion.get('title'),
            score: unbox(suggestion.get('score'))
          }
        : null
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    await session.close();
  }
});

app.get('/graph', async (req, res) => {
  if (!driver) return res.status(503).json({ error: 'DB not configured' });
  const session = driver.session();
  try {
    const nodesResult = await session.run(
      'MATCH (n) RETURN id(n) as id, labels(n) as labels, properties(n) as props LIMIT $limit',
      { limit: parseLimit(req.query.nodes, 100, 250) }
    );
    const relsResult = await session.run(
      'MATCH (a)-[r]->(b) RETURN id(r) as id, id(a) as source, id(b) as target, type(r) as type, properties(r) as props LIMIT $limit',
      { limit: parseLimit(req.query.rels, 200, 500) }
    );

    const nodes = nodesResult.records.map(r => ({ id: r.get('id').toNumber ? r.get('id').toNumber() : r.get('id'), labels: r.get('labels'), props: unbox(r.get('props')) }));
    const rels = relsResult.records.map(r => ({ id: r.get('id').toNumber ? r.get('id').toNumber() : r.get('id'), source: r.get('source').toNumber ? r.get('source').toNumber() : r.get('source'), target: r.get('target').toNumber ? r.get('target').toNumber() : r.get('target'), type: r.get('type'), props: unbox(r.get('props')) }));

    res.json({ nodes, rels });
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    await session.close();
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Server running on ${PORT}`));
