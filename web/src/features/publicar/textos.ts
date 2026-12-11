/**
 * Textos de Instagram. Regla de la tienda: nunca se escribe la marca ni el nombre comercial del modelo
 * (ni disfrazado, tipo "N1ke"): solo tipo, material y color. Así se evita que Meta bloquee la cuenta
 * por denuncias de marca registrada.
 */
import type { TextoIg } from '@/lib/types'

export const HASHTAGS = '#tenismujer #tenisguatemala #zapatosguatemala #zapatongt'

export type Elegido = {
  producto_id: number
  codigo: string
  precio: number
  tallas: string[]
  texto: TextoIg
}

/** Descripción de una publicación (lo que va al pie de la foto). */
export function descripcion(e: Elegido) {
  const t = e.texto
  const enc = e.tallas.length === 1 ? 'Última talla disponible:' : 'Tallas disponibles:'
  return [
    `${t.titulo} ${t.emoji ?? ''}`.trim(),
    t.detalle || 'Originales y nuevos ✨',
    '',
    enc,
    ...e.tallas.map((x) => `• ${x} cm`),
    '',
    `Q${e.precio} · Cuotas con Visa o Mastercard 💳`,
    '📦 Envíos a todo el país',
    '',
    '💬 Escríbenos por mensaje directo con tu talla para apartarlos.',
    '',
    t.hashtags || HASHTAGS,
  ].join('\n')
}

/** Descripción general de la publicación del anuncio (los 4 modelos). */
export function descripcionAnuncio(desde: number) {
  return [
    'Temporada navideña en ZAPATON GT 🎄',
    'Tenis originales y nuevos para mujer ✨',
    '',
    '👟 Varios modelos y tallas disponibles',
    `💳 Desde Q${desde} · Cuotas con Visa y Mastercard`,
    '📦 Envíos a todo el país',
    '',
    '💬 Escríbenos por mensaje directo con tu talla y te mostramos los modelos que tenemos para ti.',
    '',
    '#tenismujer #tenisguatemala #zapatosguatemala #regalosnavidad #zapatongt',
  ].join('\n')
}

/** Texto del anuncio pagado (Administrador de anuncios). */
export function textoPublicidad(desde: number) {
  return `Tenis originales y nuevos para mujer 🎄 Desde Q${desde}, cuotas con Visa y Mastercard y envíos a todo el país. Escríbenos y te mostramos los modelos disponibles en tu talla.`
}

/** Texto alternativo del collage del anuncio, armado con los títulos de cada modelo. */
export function altAnuncio(elegidos: Elegido[]) {
  const partes = elegidos.map((e) => e.texto.titulo.split('·').pop()!.trim().toLowerCase())
  return `${elegidos.length} pares de tenis para mujer: ${partes.join(', ')}, sobre fondo gris claro.`
}

/** Revisión simple: avisa si un texto parece llevar una marca (la lista es solo de las que vende la tienda). */
const MARCAS = /\b(adidas|puma|nike|converse|tommy|hilfiger|calvin|klein|ck|guess|keds|michael\s*kors|kors|nautica|nine\s*west|reebok|vans|gazelle|superstar|samba|campus|forum|carina|cali|mayze|court\s*royale|air\s*force|jordan|chuck|all\s*star)\b/i

export function marcaEnTexto(t: Partial<TextoIg>) {
  const todo = [t.titulo, t.detalle, t.alt, t.hashtags].filter(Boolean).join(' ').replace(/[.\-_]/g, '')
  return MARCAS.exec(todo)?.[0] ?? null
}
