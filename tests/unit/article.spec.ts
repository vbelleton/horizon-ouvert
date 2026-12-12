import { expect, test } from '@playwright/test'
import { adresseAutorisee, extraireArticle } from '../../server/utils/article'

test('seules les pages des journaux suivis sont lues', () => {
  expect(adresseAutorisee('https://www.lemonde.fr/politique/article/2026/12/11/budget.html')).not.toBeNull()
  expect(adresseAutorisee('https://theconversation.com/fr/nuits-456')).not.toBeNull()
  expect(adresseAutorisee('http://www.lemonde.fr/x')).toBeNull()
  expect(adresseAutorisee('https://lemonde.fr.exemple.com/x')).toBeNull()
  expect(adresseAutorisee('https://exemple.com/?u=https://www.lemonde.fr')).toBeNull()
  expect(adresseAutorisee('https://user:pass@www.lemonde.fr/x')).toBeNull()
  expect(adresseAutorisee('https://www.lemonde.fr:8443/x')).toBeNull()
  expect(adresseAutorisee('pas une adresse')).toBeNull()
})

test("le texte de l'article est extrait, sans menus ni encadrés", () => {
  const long = (debut: string) => `${debut} ` + 'Une phrase de corps d’article assez longue pour compter. '.repeat(2)
  const html = `<html><body>
    <nav><p>${long('Menu')}</p></nav>
    <article>
      <h1>Titre</h1>
      <p>${long('Premier paragraphe')}</p>
      <aside><p>${long('Lire aussi')}</p></aside>
      <p>Court.</p>
      <p>${long('Deuxième <em>paragraphe</em> &amp; suite')}</p>
      <script>var p = "<p>${long('script')}</p>"</script>
    </article>
    <footer><p>${long('Pied')}</p></footer>
  </body></html>`
  const p = extraireArticle(html)
  expect(p).toHaveLength(2)
  expect(p[0]).toMatch(/^Premier paragraphe/)
  expect(p[1]).toMatch(/^Deuxième paragraphe & suite/)
})
