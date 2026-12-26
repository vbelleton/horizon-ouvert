import { expect, test } from '@playwright/test'
import { VUES, catalogue, vueParId } from '../../server/utils/vues'

test('seules les vues de la liste sont relayées', () => {
  expect(vueParId('terre')?.nom).toBeTruthy()
  expect(vueParId('https://exemple.com/image.jpg')).toBeNull()
  expect(vueParId(['terre'])).toBeNull()
  expect(vueParId(undefined)).toBeNull()
})

test('chaque vue a une page à ouvrir et des images en https', () => {
  const ids = new Set<string>()
  for (const v of VUES) {
    expect(ids.has(v.id)).toBe(false)
    ids.add(v.id)
    expect(v.page).toMatch(/^https:\/\//)
    expect(v.images.length).toBeGreaterThan(0)
    for (const i of v.images) expect(i).toMatch(/^https:\/\//)
  }
})

test('le catalogue ne donne pas les adresses des images', () => {
  for (const v of catalogue()) expect(v).not.toHaveProperty('images')
})
