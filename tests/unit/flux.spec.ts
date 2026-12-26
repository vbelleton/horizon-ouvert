import { expect, test } from '@playwright/test'
import { SOURCES, choisir, lireFlux, texteBrut, videoDe, type Nouvelle } from '../../server/utils/flux'

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>franceinfo</title>
  <item>
    <title><![CDATA[Budget : l&#8217;Assemblée adopte le texte]]></title>
    <link>https://www.francetvinfo.fr/politique/budget-123.html</link>
    <description>&lt;p&gt;Les députés ont voté &amp;laquo; à l&amp;#039;arraché &amp;raquo;.&lt;/p&gt;</description>
    <pubDate>Sat, 21 Nov 2026 17:30:00 +0100</pubDate>
  </item>
  <item>
    <title>Sans lien</title>
    <description>ignoré</description>
  </item>
  <item>
    <title>Lien piégé</title>
    <link>javascript:alert(1)</link>
  </item>
</channel></rss>`

const ATOM = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>Pourquoi les nuits rallongent</title>
    <link rel="self" href="https://theconversation.com/self"/>
    <link rel="alternate" type="text/html" href="https://theconversation.com/fr/nuits-456"/>
    <summary type="html">Une explication &lt;em&gt;simple&lt;/em&gt;.</summary>
    <published>2026-11-21T08:00:00Z</published>
  </entry>
</feed>`

test('lit un flux RSS : CDATA, entités, HTML retiré, liens non http écartés', () => {
  const n = lireFlux(RSS, 'franceinfo')
  expect(n).toHaveLength(1)
  expect(n[0]!.titre).toBe('Budget : l’Assemblée adopte le texte')
  expect(n[0]!.resume).toBe('Les députés ont voté « à l\'arraché ».')
  expect(n[0]!.lien).toBe('https://www.francetvinfo.fr/politique/budget-123.html')
  expect(n[0]!.publie).toBe('2026-11-21T16:30:00.000Z')
})

test('lit un flux Atom et prend le lien alternate', () => {
  const n = lireFlux(ATOM, 'The Conversation')
  expect(n).toEqual([{
    titre: 'Pourquoi les nuits rallongent',
    resume: 'Une explication simple.',
    lien: 'https://theconversation.com/fr/nuits-456',
    source: 'The Conversation',
    publie: '2026-11-21T08:00:00.000Z',
    texte: null,
    video: null,
  }])
})

test('un résumé trop long est coupé sur un mot', () => {
  const long = 'mot '.repeat(300)
  const n = lireFlux(`<rss><channel><item><title>T</title><link>https://a.fr/x</link><description>${long}</description></item></channel></rss>`, 's')
  expect(n[0]!.resume.length).toBeLessThanOrEqual(421)
  expect(n[0]!.resume.endsWith('mot…')).toBe(true)
})

test('texteBrut ne laisse ni balise ni espace en trop', () => {
  expect(texteBrut('  <b>Un</b>\n  <i>deux</i>  ')).toBe('Un deux')
})

const nv = (titre: string, source: string): Nouvelle => ({ titre, resume: '', lien: `https://x.fr/${encodeURIComponent(titre)}`, source, publie: null, texte: null, video: null })

test('choisir alterne les sources, retire les doublons et s’arrête à 3', () => {
  const a = [nv('Grève à la SNCF', 'A'), nv('Météo', 'A'), nv('Sport', 'A')]
  const b = [nv('Grève à la SNCF !', 'B'), nv('Élections', 'B')]
  expect(choisir([a, b]).map((n) => `${n.source}:${n.titre}`)).toEqual(['A:Grève à la SNCF', 'A:Météo', 'B:Élections'])
})

test('choisir tient quand une source est muette', () => {
  expect(choisir([[], [nv('Seule', 'B')]])).toHaveLength(1)
  expect(choisir([[], []])).toEqual([])
})

test('garde le texte long (content:encoded) quand il dit plus que le résumé', () => {
  const long = 'Premier paragraphe de l’article. '.repeat(20)
  const n = lireFlux(`<rss><channel><item><title>T</title><link>https://a.fr/x</link><description>Court.</description><content:encoded><![CDATA[<p>${long}</p>]]></content:encoded></item></channel></rss>`, 's')
  expect(n[0]!.resume).toBe('Court.')
  expect(n[0]!.texte).toBe(long.trim())
  const sansPlus = lireFlux('<rss><channel><item><title>T</title><link>https://a.fr/x</link><description>Court.</description><content:encoded>Court.</content:encoded></item></channel></rss>', 's')
  expect(sansPlus[0]!.texte).toBeNull()
})

test('repère une vidéo annoncée par le flux, et seulement en https', () => {
  expect(videoDe('<enclosure url="https://v.fr/a.mp4" type="video/mp4" length="1"/>', 'https://a.fr')).toBe('https://v.fr/a.mp4')
  expect(videoDe('<media:content url="https://v.fr/clip" medium="video"/>', 'https://a.fr')).toBe('https://v.fr/clip')
  expect(videoDe('<enclosure url="https://i.fr/photo.jpg" type="image/jpeg"/>', 'https://a.fr')).toBeNull()
  expect(videoDe('<enclosure url="http://v.fr/a.mp4" type="video/mp4"/>', 'https://a.fr')).toBeNull()
  expect(videoDe('', 'https://www.youtube.com/watch?v=abc')).toBe('https://www.youtube.com/watch?v=abc')
})

test('un flux de chaîne YouTube donne des vidéos, avec leur description', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
 <title>Science Étonnante</title>
 <entry>
  <id>yt:video:abc123</id>
  <title>Pourquoi la Lune s&#39;éloigne de la Terre</title>
  <link rel="alternate" href="https://www.youtube.com/watch?v=abc123"/>
  <published>2026-12-20T17:00:00+00:00</published>
  <media:group>
   <media:title>Pourquoi la Lune s'éloigne de la Terre</media:title>
   <media:content url="https://www.youtube.com/v/abc123?version=3" type="application/x-shockwave-flash" width="640" height="390"/>
   <media:description>Chaque année, la Lune s'éloigne de 3,8 cm.</media:description>
  </media:group>
 </entry>
</feed>`
  const [n] = lireFlux(xml, 'Science Étonnante')
  expect(n!.titre).toBe('Pourquoi la Lune s\'éloigne de la Terre')
  expect(n!.video).toBe('https://www.youtube.com/watch?v=abc123')
  expect(n!.resume).toBe('Chaque année, la Lune s\'éloigne de 3,8 cm.')
  expect(n!.publie).toBe('2026-12-20T17:00:00.000Z')
})

test('chaque rubrique a au moins deux sources', () => {
  for (const r of ['france', 'monde', 'comprendre', 'regarder']) {
    expect(SOURCES.filter((s) => s.rubrique === r).length).toBeGreaterThanOrEqual(2)
  }
})
