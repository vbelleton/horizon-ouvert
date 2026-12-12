// Génère vr/hub/terres.js : les contours des terres (Natural Earth 1:110 m, domaine
// public) en dixièmes de degré, pour la carte de l'Observatoire.
//
//   npm pack world-atlas@2 topojson-client@3   (puis décompresser les deux archives)
//   node scripts/terres.cjs <world-atlas/package> <topojson-client/package> vr/hub/terres.js
const path = require('node:path')
const [atlas, client, sortie] = process.argv.slice(2)
const tc = require(path.resolve(client, 'dist/topojson-client.js'))
const topo = require(path.resolve(atlas, 'land-110m.json'))
const anneaux = []
for (const f of tc.feature(topo, topo.objects.land).features) {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
  for (const p of polys) {
    const r = p[0]
    if (r.length >= 4) anneaux.push(r.map(([x, y]) => [Math.round(x * 10), Math.round(y * 10)]).flat())
  }
}
require('node:fs').writeFileSync(sortie, `// Les terres du globe (Natural Earth 1:110 m, domaine public, via world-atlas, ISC).
// Chaque anneau : longitude, latitude, ... en dixièmes de degré. Généré par scripts/terres.cjs.
window.HUB_TERRES = ${JSON.stringify(anneaux)}
`)
console.log(anneaux.length, 'anneaux')
