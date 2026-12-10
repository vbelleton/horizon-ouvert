// Veille : visite chaque adresse de projets/projets.json, écrit projets/STATUT.md,
// et sort en erreur (code 1) si un projet ne répond pas comme attendu.
import { readFileSync, writeFileSync } from 'node:fs'
const { projets } = JSON.parse(readFileSync(new URL('../projets/projets.json', import.meta.url), 'utf8'))
const lignes = []
let pannes = 0
for (const p of projets) {
  if (!p.adresses.length) { lignes.push(`| ⚪ ${p.nom} | pas d'adresse à vérifier | ${p.notes ?? ''} |`); continue }
  for (const a of p.adresses) {
    const attendu = a.attendu ?? 200
    let etat, detail
    const t0 = Date.now()
    try {
      const r = await fetch(a.url, { redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'veille-projets' } })
      detail = `${r.status} en ${Date.now() - t0} ms`
      etat = r.status === attendu ? '🟢' : '🔴'
    } catch (e) { etat = '🔴'; detail = `injoignable (${e.name})` }
    if (etat === '🔴') pannes++
    lignes.push(`| ${etat} ${p.nom} | ${a.url} — ${detail} | ${a.aide ?? ''} |`)
  }
}
const maintenant = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })
const md = `# État des projets\n\nVérifié le ${maintenant} (Paris). ${pannes ? `**${pannes} point(s) à regarder.**` : 'Tout répond.'}\n\n| Projet | Vérification | Note |\n|---|---|---|\n${lignes.join('\n')}\n`
writeFileSync(new URL('../projets/STATUT.md', import.meta.url), md)
console.log(md)
if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: 'a' })
process.exit(pannes ? 1 : 0)
