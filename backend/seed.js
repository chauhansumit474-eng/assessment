const neo4j = require('neo4j-driver');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.join(__dirname, '.env') });

const uri = process.env.COGNODB_URI;
const user = process.env.COGNODB_USER || 'cognodb';
const password = process.env.COGNODB_PASSWORD;

if (!uri || !password) {
  console.error('Missing env, set COGNODB_URI and COGNODB_PASSWORD');
  process.exit(1);
}

const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));

async function seed() {
  const session = driver.session();
  try {
    await session.run('MATCH (n) DETACH DELETE n');

    // Create sample people and movies and ratings
    const seedQuery = `
    CREATE (alice:Person {name:'Alice'})
    CREATE (bob:Person {name:'Bob'})
    CREATE (carol:Person {name:'Carol'})
    CREATE (dave:Person {name:'Dave'})
    CREATE (eve:Person {name:'Eve'})

    CREATE (m1:Movie {title:'The Matrix', year:1999})
    CREATE (m2:Movie {title:'Inception', year:2010})
    CREATE (m3:Movie {title:'Interstellar', year:2014})
    CREATE (m4:Movie {title:'The Godfather', year:1972})
    CREATE (m5:Movie {title:'The Dark Knight', year:2008})
    CREATE (m6:Movie {title:'Arrival', year:2016})
    CREATE (m7:Movie {title:'Blade Runner 2049', year:2017})

    CREATE (alice)-[:RATED {score:5}]->(m1)
    CREATE (alice)-[:RATED {score:4}]->(m2)
    CREATE (alice)-[:RATED {score:4}]->(m6)
    CREATE (bob)-[:RATED {score:5}]->(m2)
    CREATE (bob)-[:RATED {score:4}]->(m3)
    CREATE (bob)-[:RATED {score:5}]->(m5)
    CREATE (carol)-[:RATED {score:5}]->(m4)
    CREATE (carol)-[:RATED {score:4}]->(m1)
    CREATE (carol)-[:RATED {score:5}]->(m5)
    CREATE (dave)-[:RATED {score:5}]->(m3)
    CREATE (dave)-[:RATED {score:4}]->(m6)
    CREATE (dave)-[:RATED {score:5}]->(m7)
    CREATE (eve)-[:RATED {score:5}]->(m1)
    CREATE (eve)-[:RATED {score:4}]->(m7)
    CREATE (eve)-[:RATED {score:4}]->(m4)

    CREATE (alice)-[:FRIEND]->(bob)
    CREATE (bob)-[:FRIEND]->(carol)
    CREATE (carol)-[:FRIEND]->(dave)
    CREATE (dave)-[:FRIEND]->(eve)
    CREATE (eve)-[:FRIEND]->(alice)
    `;

    await session.run(seedQuery);
    console.log('Seed completed');
  } catch (err) {
    console.error(err);
  } finally {
    await session.close();
    await driver.close();
  }
}

seed();
