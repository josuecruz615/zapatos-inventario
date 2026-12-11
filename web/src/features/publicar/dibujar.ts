/**
 * Dibuja en el navegador las imágenes de Instagram con el mismo diseño de las carpetas de `publicaciones`
 * (scripts de Python en ZAPATOS/propuesta-diseno). Las partes fijas (fondos navideños, títulos, logo,
 * "Cómo comprar") están en /public/publicar y las genera `exportar_app.py`; aquí solo se agrega lo que
 * cambia: zapatos, precios y tallas.
 */

type Fuente = CanvasImageSource & { width: number; height: number }

const FUENTE = {
  normal: '"Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif',
  angosta: '"Arial Narrow", "Helvetica Neue", Arial, sans-serif',
  gotica: '"Century Gothic", "Avenir Next", Futura, "Helvetica Neue", sans-serif',
}
const INK = '#1c1c1c'
const GRIS = '#6e6e6e'
const CREMA = 'rgb(248,242,232)'

/** Temas de color de las historias (fondos en /public/publicar, hechos por fondos_extra.py). */
export const temas = {
  rojo: { nombre: 'Rojo', chip: 'rgb(240,214,150)', chipTexto: 'rgb(92,8,20)', texto: CREMA, sombra: true },
  verde: { nombre: 'Verde', chip: 'rgb(178,24,42)', chipTexto: '#ffffff', texto: CREMA, sombra: true },
  azul: { nombre: 'Azul noche', chip: 'rgb(214,222,236)', chipTexto: 'rgb(12,28,70)', texto: '#ffffff', sombra: true },
  negro: { nombre: 'Negro y dorado', chip: 'rgb(240,214,150)', chipTexto: 'rgb(20,16,10)', texto: '#ffffff', sombra: true },
  rosa: { nombre: 'Rosa', chip: 'rgb(168,38,82)', chipTexto: '#ffffff', texto: 'rgb(84,24,44)', sombra: false },
}
export type Tema = keyof typeof temas

// ------------------------------------------------------------------ utilidades
const cache = new Map<string, Promise<ImageBitmap>>()

/** Carga una imagen (de la app o de Supabase) sin "ensuciar" el lienzo. */
export function cargar(url: string): Promise<ImageBitmap> {
  if (!cache.has(url)) {
    cache.set(url, fetch(url).then((r) => {
      if (!r.ok) throw new Error(`No se pudo cargar una foto (${r.status})`)
      return r.blob()
    }).then((b) => createImageBitmap(b)).catch((e) => { cache.delete(url); throw e }))
  }
  return cache.get(url)!
}

function lienzo(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  return { c, ctx }
}

export function aArchivo(c: HTMLCanvasElement, nombre: string, tipo: 'image/jpeg' | 'image/png' = 'image/jpeg'): Promise<File> {
  return new Promise((ok, mal) => c.toBlob((b) => b ? ok(new File([b], nombre, { type: tipo })) : mal(new Error('No se pudo crear la imagen')), tipo, 0.95))
}

/** Prepara las fuentes del sistema antes de dibujar (si no están, el navegador usa la siguiente de la lista). */
export async function prepararFuentes() {
  await Promise.all([
    `bold 120px ${FUENTE.normal}`, `40px ${FUENTE.normal}`, `bold 50px ${FUENTE.angosta}`, `58px ${FUENTE.gotica}`,
  ].map((f) => document.fonts?.load(f).catch(() => undefined)))
}

function redondeado(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/**
 * Coloca la foto cuadrada homologada en un recuadro más alto sin deformarla: arriba y abajo se
 * prolonga el color de su propio borde (tomado de una versión muy pequeña, así no salen rayas).
 */
function fotoAlta(ctx: CanvasRenderingContext2D, foto: Fuente, x: number, y: number, w: number, h: number, arriba: number) {
  const { c: mini } = lienzo(48, 48)
  mini.getContext('2d')!.drawImage(foto, 0, 0, 48, 48)
  ctx.drawImage(mini, 0, 1, 48, 1, x, y, w, arriba + 2)
  ctx.drawImage(mini, 0, 46, 48, 1, x, y + arriba + w - 2, w, h - arriba - w + 2)
  ctx.drawImage(foto, x, y + arriba, w, w)
}

function textoCentrado(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, fuente: string, color: string, sombra = false) {
  ctx.save()
  ctx.font = fuente
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (sombra) { ctx.shadowColor = 'rgba(0,0,0,.47)'; ctx.shadowBlur = 12; ctx.shadowOffsetX = 3; ctx.shadowOffsetY = 5 }
  ctx.fillText(t, x, y)
  ctx.restore()
}

/** Foto en tarjeta blanca redondeada con sombra, centrada en (cx, cy) y girada `grados` (a favor del reloj). */
function tarjeta(ctx: CanvasRenderingContext2D, foto: CanvasImageSource, fw: number, fh: number,
  cx: number, cy: number, borde: number, radio: number, grados = 0, recorte?: [number, number, number, number]) {
  const w = fw + 2 * borde
  const h = fh + 2 * borde
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((grados * Math.PI) / 180)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,.47)'; ctx.shadowBlur = 44; ctx.shadowOffsetX = 6; ctx.shadowOffsetY = 18
  ctx.fillStyle = '#fff'
  redondeado(ctx, -w / 2, -h / 2, w, h, radio)
  ctx.fill()
  ctx.restore()
  redondeado(ctx, -fw / 2, -fh / 2, fw, fh, Math.max(4, radio - borde))
  ctx.clip()
  if (recorte) ctx.drawImage(foto, ...recorte, -fw / 2, -fh / 2, fw, fh)
  else ctx.drawImage(foto, -fw / 2, -fh / 2, fw, fh)
  ctx.restore()
}

function chips(ctx: CanvasRenderingContext2D, y: number, tallas: string[], fondo: string, color: string) {
  const alto = 84
  const gap = 24
  ctx.save()
  ctx.font = `bold 50px ${FUENTE.angosta}`
  const etiquetas = tallas.map((t) => `${t} cm`)
  const anchos = etiquetas.map((e) => ctx.measureText(e).width + 70)
  let x = (1080 - anchos.reduce((a, b) => a + b, 0) - gap * (anchos.length - 1)) / 2
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  etiquetas.forEach((e, i) => {
    ctx.fillStyle = fondo
    redondeado(ctx, x, y - alto / 2, anchos[i], alto, alto / 2)
    ctx.fill()
    ctx.fillStyle = color
    ctx.fillText(e, x + anchos[i] / 2, y + 2)
    x += anchos[i] + gap
  })
  ctx.restore()
}

// ------------------------------------------------------------------ piezas

/** Publicación 1080×1350: foto, logo arriba al centro y precio abajo. */
export async function publicacion(foto: Fuente, precio: number) {
  const { c, ctx } = lienzo(1080, 1350)
  fotoAlta(ctx, foto, 0, 0, 1080, 1350, 125)
  const logo = await cargar('/publicar/logo-negro.png')
  ctx.drawImage(logo, 280, 62, 520, (520 * logo.height) / logo.width)
  const yb = 1100
  ctx.fillStyle = INK
  ctx.textBaseline = 'top'
  ctx.font = `bold 46px ${FUENTE.normal}`
  ctx.fillText('Q', 90, yb + 52)
  const xq = 90 + ctx.measureText('Q').width + 2
  ctx.font = `bold 120px ${FUENTE.normal}`
  ctx.fillText(String(precio), xq, yb + 18)
  ctx.fillStyle = GRIS
  ctx.font = `bold 30px ${FUENTE.angosta}`
  ctx.fillText('CUOTAS CON VISA O MASTERCARD', 90, yb + 172)
  return c
}

/** Historia de un zapato: fondo navideño, publicación en tarjeta (o vacío para pegar la publicación) y tallas. */
export async function historiaZapato(tema: Tema, post: HTMLCanvasElement | null, tallas: string[]) {
  const t = temas[tema]
  const { c, ctx } = lienzo(1080, 1920)
  ctx.drawImage(await cargar(`/publicar/marco-${tema}.webp`), 0, 0, 1080, 1920)
  if (post) tarjeta(ctx, post, 752, 940, 540, 790, 14, 26)
  chips(ctx, 1500, tallas, t.chip, t.chipTexto)
  return c
}

/** Historia "Nuevos modelos de temporada" con 3 zapatos en tarjetas giradas. */
export async function historiaCollage(tema: Tema, fotos: Fuente[]) {
  const { c, ctx } = lienzo(1080, 1920)
  ctx.drawImage(await cargar(`/publicar/collage-${tema}.webp`), 0, 0, 1080, 1920)
  const lugares: [number, number, number][] = [[285, 945, -4], [795, 945, 4], [540, 1390, -2]]
  fotos.slice(0, 3).forEach((f, i) => {
    const k = f.width / 1080 // recorte cercano al zapato: (90,120)-(990,960) en una foto de 1080
    const [cx, cy, g] = lugares[i]
    tarjeta(ctx, f, 450, 420, cx, cy, 12, 28, g, [90 * k, 120 * k, 900 * k, 840 * k])
  })
  return c
}

/** Collage del anuncio: 4 fotos de borde a borde con @ZAPATONGT al centro (estilo de las publicaciones de mayo). */
export function anuncioCuadricula(fotos: Fuente[]) {
  const W = 1080, H = 1350, GAP = 14
  const cw = (W - GAP) / 2, ch = (H - GAP) / 2
  const { c, ctx } = lienzo(W, H)
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, W, H)
  fotos.slice(0, 4).forEach((f, i) => {
    fotoAlta(ctx, f, (i % 2) * (cw + GAP), Math.floor(i / 2) * (ch + GAP), cw, ch, (ch - cw) / 2)
  })
  ctx.font = `58px ${FUENTE.gotica}`
  const t = '@ZAPATONGT'
  const bw = ctx.measureText(t).width + 110, bh = 104
  ctx.fillStyle = '#fff'
  ctx.fillRect((W - bw) / 2, (H - bh) / 2, bw, bh)
  textoCentrado(ctx, t, W / 2, H / 2 + 2, `58px ${FUENTE.gotica}`, '#141414')
  return c
}

/** Solo el zapato, 1080×1350, sin logo ni precio (fotos 2 a 5 del carrusel del anuncio). */
export function fotoLimpia(foto: Fuente) {
  const { c, ctx } = lienzo(1080, 1350)
  fotoAlta(ctx, foto, 0, 0, 1080, 1350, 135)
  return c
}

/** Historia verde del anuncio: los 4 zapatos en tarjetas y "Desde Q…". */
export async function historiaAnuncio(tema: Tema, fotos: Fuente[], desde: number) {
  const t = temas[tema]
  const { c, ctx } = lienzo(1080, 1920)
  ctx.drawImage(await cargar(`/publicar/anuncio-${tema}.webp`), 0, 0, 1080, 1920)
  const lado = 380, gap = 40, b = 12
  fotos.slice(0, 4).forEach((f, i) => {
    const x = 140 + (i % 2) * (lado + gap)
    const y = 680 + Math.floor(i / 2) * (lado + gap)
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,.27)'; ctx.shadowBlur = 28; ctx.shadowOffsetX = 4; ctx.shadowOffsetY = 12
    ctx.fillStyle = '#fff'
    redondeado(ctx, x - b, y - b, lado + 2 * b, lado + 2 * b, 24 + b)
    ctx.fill()
    ctx.restore()
    ctx.save()
    redondeado(ctx, x, y, lado, lado, 24)
    ctx.clip()
    ctx.drawImage(f, x, y, lado, lado)
    ctx.restore()
  })
  textoCentrado(ctx, `Desde Q${desde} · Cuotas con Visa y Mastercard`, 540, 1550, `40px ${FUENTE.normal}`, t.texto, t.sombra)
  textoCentrado(ctx, 'Envíos a todo el país', 540, 1608, `40px ${FUENTE.normal}`, t.texto, t.sombra)
  return c
}

/** Imágenes fijas: se copian tal cual. */
export async function fija(ruta: string, nombre: string): Promise<File> {
  const r = await fetch(ruta)
  const b = await r.blob()
  return new File([b], nombre, { type: b.type || 'image/jpeg' })
}

/** Convierte una imagen fija (webp) a PNG para que Instagram y Fotos la acepten sin problema. */
export async function fijaComoPng(ruta: string, nombre: string) {
  const img = await cargar(ruta)
  const { c, ctx } = lienzo(img.width, img.height)
  ctx.drawImage(img, 0, 0)
  return aArchivo(c, nombre, 'image/png')
}
