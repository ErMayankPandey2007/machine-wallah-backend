import test from 'node:test'
import assert from 'node:assert/strict'
import { translateBatch } from '../src/controllers/translateController.js'

function makeRes() {
  return {
    code: 200,
    data: null,
    status(c) {
      this.code = c
      return this
    },
    json(payload) {
      this.data = payload
      return this
    },
  }
}

test('translateBatch validates target and translates Latin to Hindi & Devanagari to English via cache', async (t) => {
  const badTarget = makeRes()
  await translateBatch({ body: { texts: ['Hello'], target: 'fr' } }, badTarget)
  assert.equal(badTarget.code, 400)

  const badTexts = makeRes()
  await translateBatch({ body: { texts: 'Hello', target: 'hi' } }, badTexts)
  assert.equal(badTexts.code, 400)

  t.mock.method(globalThis, 'fetch', async (url) => {
    const q = decodeURIComponent(new URL(url).searchParams.get('q') || '')
    const tl = new URL(url).searchParams.get('tl')
    const out = tl === 'hi' ? `HI:${q}` : `EN:${q}`
    return {
      ok: true,
      async json() {
        return [[[out, q]]]
      },
    }
  })

  const hiRes = makeRes()
  await translateBatch({ body: { texts: ['Excavator', '12345', 'Excavator'], target: 'hi' } }, hiRes)
  assert.equal(hiRes.code, 200)
  assert.equal(hiRes.data.data.translations['Excavator'], 'HI:Excavator')
  assert.equal(hiRes.data.data.translations['12345'], '12345')

  const enRes = makeRes()
  await translateBatch({ body: { texts: ['सीमेंट', 'Cement'], target: 'en' } }, enRes)
  assert.equal(enRes.code, 200)
  assert.equal(enRes.data.data.translations['सीमेंट'], 'EN:सीमेंट')
  assert.equal(enRes.data.data.translations['Cement'], 'Cement')
})
