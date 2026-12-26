// Lecture de flux RSS et Atom, sans dépendance et sans DOM : ce code tourne
// dans un Worker Cloudflare, où DOMParser n'existe pas.
//
// Le Hub montre peu de nouvelles, choisies : trois rubriques, trois titres
// chacune, pas de défilement infini. Être informé, pas submergé.

export type Rubrique = 'france' | 'monde' | 'comprendre' | 'regarder'

export type Source = {
  rubrique: Rubrique
  nom: string
  url: string
}

export type Nouvelle = {
  titre: string
  resume: string
  lien: string
  source: string
  publie: string | null // ISO 8601, ou null si le flux ne donne pas de date
  texte: string | null // le texte plus long que certains flux publient (lecture dans le casque)
  video: string | null // lien vers une vidéo, quand le flux en annonce une
}

// Sources gratuites, francophones, sans compte. Au moins deux par rubrique : si
// l'une tombe, l'autre suffit.
export const SOURCES: Source[] = [
  { rubrique: 'france', nom: 'franceinfo', url: 'https://www.francetvinfo.fr/titres.rss' },
  { rubrique: 'france', nom: 'Le Monde', url: 'https://www.lemonde.fr/rss/une.xml' },
  { rubrique: 'monde', nom: 'RFI', url: 'https://www.rfi.fr/fr/rss' },
  { rubrique: 'monde', nom: 'Courrier international', url: 'https://www.courrierinternational.com/feed/all/rss.xml' },
  { rubrique: 'comprendre', nom: 'The Conversation', url: 'https://theconversation.com/fr/articles.atom' },
  { rubrique: 'comprendre', nom: 'Le Monde Sciences', url: 'https://www.lemonde.fr/sciences/rss_full.xml' },
  // À regarder : des chaînes de vulgarisation francophones reconnues, une par
  // discipline (histoire, sciences, économie, philosophie, maths), lues par
  // le flux public de YouTube. Chaque titre est une vidéo.
  { rubrique: 'regarder', nom: 'Nota Bene', url: youtube('UCP46_MXP_WG_auH88FnfS1A') },
  { rubrique: 'regarder', nom: 'Science Étonnante', url: youtube('UCaNlbnghtwlsGF-KzAFThqA') },
  { rubrique: 'regarder', nom: 'Heu?reka', url: youtube('UC7sXGI8p8PvKosLWagkK9wQ') },
  { rubrique: 'regarder', nom: 'Monsieur Phi', url: youtube('UCqA8H22FwgBVcF3GJpp0MQw') },
  { rubrique: 'regarder', nom: 'Mickaël Launay', url: youtube('UC4PasDd25MXqlXBogBw9CAg') },
]

function youtube(chaine: string): string {
  return `https://www.youtube.com/feeds/videos.xml?channel_id=${chaine}`
}

export const PAR_RUBRIQUE = 3
const RESUME_MAX = 420
const TEXTE_MAX = 3000

const ENTITES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”',
  hellip: '…', ndash: '–', mdash: '—', eacute: 'é', egrave: 'è', ecirc: 'ê',
  agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', ucirc: 'û', ugrave: 'ù',
  icirc: 'î', iuml: 'ï', euml: 'ë', oelig: 'œ', Eacute: 'É', Agrave: 'À',
}

export function decoderEntites(texte: string): string {
  return texte.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, code: string) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(n) ? String.fromCodePoint(n) : tout
    }
    return ENTITES[code] ?? tout
  })
}

// Texte brut d'un fragment : CDATA déballé, balises retirées, entités décodées.
export function texteBrut(fragment: string): string {
  const sansCdata = fragment.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  // Les flux encodent souvent le HTML du résumé (&lt;p&gt;) : on décode
  // d'abord, puis on retire les balises, puis on décode ce qui reste.
  const decode = decoderEntites(sansCdata)
  const sansBalises = decode.replace(/<[^>]*>/g, ' ')
  return decoderEntites(sansBalises)
    .replace(/\s+/g, ' ')
    // « <em>simple</em>. » ne doit pas devenir « simple . » (on garde
    // l'espace français devant : ; ! ?).
    .replace(/ ([.,)…])/g, '$1')
    .trim()
}

function balise(bloc: string, nom: string): string | null {
  const m = bloc.match(new RegExp(`<${nom}(?:\\s[^>]*)?>([\\s\\S]*?)</${nom}>`, 'i'))
  return m ? m[1]! : null
}

function lienAtom(bloc: string): string | null {
  const liens = [...bloc.matchAll(/<link\b([^>]*)\/?>/gi)].map((m) => m[1]!)
  const attr = (a: string, nom: string) => a.match(new RegExp(`${nom}\\s*=\\s*"([^"]*)"`, 'i'))?.[1] ?? null
  const alt = liens.find((a) => (attr(a, 'rel') ?? 'alternate') === 'alternate')
  return alt ? attr(alt, 'href') : null
}

function dateIso(brut: string | null): string | null {
  if (!brut) return null
  const d = new Date(texteBrut(brut))
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

function couper(texte: string, max: number): string {
  if (texte.length <= max) return texte
  const coupe = texte.slice(0, max)
  const espace = coupe.lastIndexOf(' ')
  return `${coupe.slice(0, espace > max * 0.6 ? espace : max).trimEnd()}…`
}

// Une vidéo annoncée par le flux : pièce jointe (enclosure, media:content) de
// type vidéo, ou article qui est lui-même une vidéo YouTube.
export function videoDe(bloc: string, lien: string): string | null {
  for (const m of bloc.matchAll(/<(?:enclosure|media:content)\b([^>]*)>/gi)) {
    const attrs = m[1]!
    const url = attrs.match(/url\s*=\s*"([^"]+)"/i)?.[1]
    const type = attrs.match(/type\s*=\s*"([^"]+)"/i)?.[1] ?? ''
    const medium = attrs.match(/medium\s*=\s*"([^"]+)"/i)?.[1] ?? ''
    if (url && /^https:\/\//.test(url) && (type.startsWith('video/') || medium === 'video' || /\.(mp4|webm)(\?|$)/i.test(url))) {
      return decoderEntites(url)
    }
  }
  if (/^https:\/\/(www\.)?(youtube\.com\/watch|youtu\.be\/)/.test(lien)) return lien
  return null
}

// Lit un flux RSS 2.0 ou Atom et renvoie ses articles, dans l'ordre du flux.
export function lireFlux(xml: string, source: string): Nouvelle[] {
  const blocs = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)]
  const nouvelles: Nouvelle[] = []
  for (const [, type, bloc] of blocs) {
    const titre = texteBrut(balise(bloc!, 'title') ?? '')
    const lien = type!.toLowerCase() === 'entry'
      ? lienAtom(bloc!)
      : texteBrut(balise(bloc!, 'link') ?? '') || texteBrut(balise(bloc!, 'guid') ?? '')
    if (!titre || !lien || !/^https?:\/\//.test(lien)) continue
    const resume = texteBrut(
      balise(bloc!, 'description') ?? balise(bloc!, 'summary') ?? balise(bloc!, 'content') ?? balise(bloc!, 'media:description') ?? '',
    )
    // Texte long : content:encoded (RSS) ou content (Atom), s'il dit plus que le résumé.
    const long = texteBrut(balise(bloc!, 'content:encoded') ?? (type!.toLowerCase() === 'entry' ? balise(bloc!, 'content') ?? '' : ''))
    nouvelles.push({
      titre,
      resume: couper(resume, RESUME_MAX),
      texte: long.length > resume.length + 80 ? couper(long, TEXTE_MAX) : null,
      video: videoDe(bloc!, lien),
      lien,
      source,
      publie: dateIso(balise(bloc!, 'pubDate') ?? balise(bloc!, 'published') ?? balise(bloc!, 'updated') ?? balise(bloc!, 'dc:date')),
    })
  }
  return nouvelles
}

// Choisit au plus `n` nouvelles pour une rubrique, en alternant les sources
// (pour ne pas voir le monde par un seul regard) et sans doublon de titre.
export function choisir(parSource: Nouvelle[][], n = PAR_RUBRIQUE): Nouvelle[] {
  const choisies: Nouvelle[] = []
  const vus = new Set<string>()
  const cle = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  for (let rang = 0; choisies.length < n && parSource.some((l) => l.length > rang); rang++) {
    for (const liste of parSource) {
      const nv = liste[rang]
      if (!nv || vus.has(cle(nv.titre))) continue
      vus.add(cle(nv.titre))
      choisies.push(nv)
      if (choisies.length === n) break
    }
  }
  return choisies
}
