// Les vues en direct de l'Observatoire : des images publiques, rafraîchies par
// leur source toutes les quelques minutes, que le Hub affiche dans la scène
// (une vidéo ne se projette pas dans le casque, une image si).
//
// Le navigateur ne peut pas peindre dans la scène une image d'un autre site qui
// ne l'autorise pas (CORS) : le serveur la relaie. Liste fermée : ce n'est pas
// un relais ouvert, seules ces adresses sont lues.

export type Vue = {
  id: string
  nom: string
  detail: string
  source: string
  page: string // la page de la source, ouverte au clic (exigée par certaines sources)
  images: string[] // dans l'ordre : la première qui répond est servie
}

export const VUES: Vue[] = [
  {
    id: 'terre',
    nom: 'La Terre vue de l’espace',
    detail: 'Les Amériques et l’Atlantique, vus par le satellite GOES-Est, à 36 000 km. Image renouvelée toutes les 10 minutes.',
    source: 'NOAA',
    page: 'https://www.star.nesdis.noaa.gov/GOES/fulldisk.php?sat=G19',
    images: [
      'https://cdn.star.nesdis.noaa.gov/GOES19/ABI/FD/GEOCOLOR/1808x1808.jpg',
      'https://cdn.star.nesdis.noaa.gov/GOES19/ABI/FD/GEOCOLOR/678x678.jpg',
    ],
  },
  {
    id: 'soleil',
    nom: 'Le Soleil, aujourd’hui',
    detail: 'La couronne du Soleil en ultraviolet, vue par l’observatoire SDO de la NASA.',
    source: 'NASA SDO',
    page: 'https://sdo.gsfc.nasa.gov/data/',
    images: [
      'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_0171.jpg',
      'https://umbra.gsfc.nasa.gov/images/latest_aia_171.gif',
    ],
  },
  {
    id: 'kilauea',
    nom: 'Le volcan Kīlauea, à Hawaï',
    detail: 'La caldeira du sommet, vue du belvédère d’Uēkahuna. Caméra de l’Observatoire volcanologique d’Hawaï.',
    source: 'USGS',
    page: 'https://www.usgs.gov/media/webcams/k2cam-live-image-kaluapele-kilauea-caldera-uekahuna-bluff',
    images: ['https://volcanoes.usgs.gov/observatories/hvo/cams/K2cam/images/M.jpg'],
  },
  {
    id: 'alpes',
    nom: 'Les Alpes, à 2 366 m',
    detail: 'La Meilerhütte, dans le massif du Wetterstein, entre la Bavière et le Tyrol.',
    source: 'foto-webcam.eu',
    page: 'https://www.foto-webcam.eu/webcam/meilerhuette-nord/',
    images: ['https://www.foto-webcam.eu/webcam/meilerhuette-nord/current/1200.jpg'],
  },
]

export const TAILLE_MAX = 4 * 1024 * 1024

export function vueParId(id: unknown): Vue | null {
  return typeof id === 'string' ? VUES.find((v) => v.id === id) ?? null : null
}

// Ce que le Hub doit savoir pour afficher les vues (sans les adresses des images).
export function catalogue() {
  return VUES.map(({ id, nom, detail, source, page }) => ({ id, nom, detail, source, page }))
}
