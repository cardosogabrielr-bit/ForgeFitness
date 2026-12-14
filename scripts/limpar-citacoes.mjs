// Remove citações de criadores de conteúdo das dicas (fica só o link do vídeo)
export const CRIADORES = /\b(LeanBeefPatty|Jeff Nippard|Chris Bumstead|Brett Wilkin|Jesse James West|CBum|Nippard|Patty)\b/i

export function limparDica(t) {
  if (!t) return t
  let s = t
    // "Rótulo / Rotina Fulano (VID-012, 00:47): texto" → "Rótulo: texto"
    .replace(/\s*\/\s*[^:.()]*?\(\s*VID-\d+[^)]*\)\s*:/g, ':')
    // "(VID-012, 00:47)" soltos
    .replace(/\s*\(\s*VID-\d+[^)]*\)/g, '')
  // frases que ainda citam um criador: tira só o nome e conectivos
  s = s.replace(/\s*(segundo|de acordo com|conforme|por|via|do|da|de)?\s*(o |a )?(LeanBeefPatty|Jeff Nippard|Chris Bumstead( & Brett Wilkin)?|Brett Wilkin|Jesse James West)\b/gi, '')
  return s.replace(/\s{2,}/g, ' ').replace(/\s+([.,:;])/g, '$1').trim()
}
