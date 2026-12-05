let calls = 0
const original = Date.prototype.toLocaleDateString
Date.prototype.toLocaleDateString = function (locale, options) {
  if (locale === 'sv-SE') return ++calls === 1 ? '2026-11-28' : '2026-11-29'
  return original.call(this, locale, options)
}
