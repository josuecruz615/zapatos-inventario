import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronDown, ClipboardCopy, Download, ImageDown, Megaphone, RefreshCw, Search, Sparkles, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form'
import { Badge, Card, Empty, FotoProducto, PageHeader, Segmented, Skeleton } from '@/components/ui/misc'
import {
  clavesPublicar, guardarTextosIg, useFotosCatalogo, useInventario, useRegistrarPublicaciones, useTextosIg,
  useUltimasPublicaciones, useVentasPorProducto,
} from '@/lib/api'
import { compartir, esIOS, puedeCompartirArchivos } from '@/lib/dispositivo'
import type { Producto, TextoIg } from '@/lib/types'
import { cn, hoyGT, mensajeError, normalizar, talla } from '@/lib/utils'
import * as D from './dibujar'
import { altAnuncio, descripcion, descripcionAnuncio, HASHTAGS, marcaEnTexto, textoPublicidad, type Elegido } from './textos'

/** Días sin volver a sugerir un modelo ya publicado. */
const DIAS_DESCANSO = 14

type Candidato = {
  p: Producto
  fotos: string[]
  tallas: string[]
  ventasFamilia: number
  ultima: string | null
  dias: number | null
}

type Pieza = { nombre: string; archivo: File; url: string }
type Resultado = {
  dia: Pieza[]
  publicaciones: { e: Elegido; fotos: Pieza[]; rojas: Pieza[]; texto: string }[]
  anuncio: { carrusel: Pieza[]; verdes: Pieza[]; texto: string; publicidad: string; alt: string }
  comoComprar: Pieza
}

const familia = (nombre: string) => nombre.trim().split(/\s+/)[0]?.toUpperCase() ?? ''
const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000)

function textoInicial(id: number, guardado?: TextoIg): TextoIg {
  return guardado ?? { producto_id: id, titulo: 'Tenis para mujer', emoji: '👟', detalle: 'Originales y nuevos ✨', alt: '', hashtags: HASHTAGS }
}

const pieza = (archivo: File): Pieza => ({ nombre: archivo.name, archivo, url: URL.createObjectURL(archivo) })

export default function Publicar() {
  const qc = useQueryClient()
  const inventario = useInventario()
  const fotos = useFotosCatalogo()
  const ventas = useVentasPorProducto()
  const ultimas = useUltimasPublicaciones()
  const textos = useTextosIg()
  const registrar = useRegistrarPublicaciones()

  const [cuantas, setCuantas] = useState<'3' | '4'>('4')
  const [elegidos, setElegidos] = useState<number[] | null>(null)
  const [edicion, setEdicion] = useState<Record<number, { texto: TextoIg; precio: number }>>({})
  const [avance, setAvance] = useState<string | null>(null)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [anotado, setAnotado] = useState(false)
  const [temaZapato, setTemaZapato] = useState<D.Tema>('rojo')
  const [temaAnuncio, setTemaAnuncio] = useState<D.Tema>('verde')
  const [busca, setBusca] = useState('')
  const [todos, setTodos] = useState(false)
  const hoy = hoyGT()

  const candidatos = useMemo<Candidato[]>(() => {
    if (!inventario.data || !fotos.data || !ventas.data || !ultimas.data) return []
    const porFamilia = new Map<string, number>()
    for (const v of ventas.data) porFamilia.set(familia(v.nombre), (porFamilia.get(familia(v.nombre)) ?? 0) + v.unidades_vendidas)
    return inventario.data
      .filter((p) => p.activo && p.existencia_total > 0)
      .map((p) => {
        const f = (fotos.data.get(p.id) ?? []).filter((x) => x.orden <= 4).sort((a, b) => a.orden - b.orden)
        const u = ultimas.data.get(p.id)
        return {
          p,
          fotos: f.map((x) => x.url),
          tallas: p.tallas.filter((t) => t.existencia > 0).sort((a, b) => a.talla - b.talla).map((t) => talla(t.talla)),
          ventasFamilia: porFamilia.get(familia(p.nombre)) ?? 0,
          ultima: u?.ultima_publicacion ?? null,
          dias: u ? diasEntre(u.ultima_publicacion, hoy) : null,
        }
      })
      .filter((c) => c.fotos.length === 4)
      .sort((a, b) =>
        Number(a.dias !== null && a.dias < DIAS_DESCANSO) - Number(b.dias !== null && b.dias < DIAS_DESCANSO)
        || b.tallas.length - a.tallas.length
        || b.ventasFamilia - a.ventasFamilia
        || b.p.existencia_total - a.p.existencia_total)
  }, [inventario.data, fotos.data, ventas.data, ultimas.data, hoy])

  const sugeridos = useMemo(() => candidatos.slice(0, Number(cuantas)).map((c) => c.p.id), [candidatos, cuantas])
  const seleccion = elegidos ?? sugeridos
  const rango = useMemo(() => new Map(candidatos.map((c, i) => [c.p.id, i])), [candidatos])
  const porId = useMemo(() => new Map(candidatos.map((c) => [c.p.id, c])), [candidatos])

  // Orden de subida: el mejor va al final para que quede de primero en el perfil.
  const orden = useMemo(() => [...seleccion].filter((id) => porId.has(id)).sort((a, b) => rango.get(b)! - rango.get(a)!), [seleccion, rango, porId])

  /** Textos y precio de un modelo: lo que se editó aquí, o lo guardado, o un texto base. */
  const datos = (id: number) => edicion[id] ?? { texto: textoInicial(id, textos.data?.get(id)), precio: porId.get(id)!.p.precio }

  function alternar(id: number) {
    setResultado(null)
    setAnotado(false)
    setElegidos((prev) => {
      const actual = prev ?? sugeridos
      return actual.includes(id) ? actual.filter((x) => x !== id) : [...actual, id]
    })
  }

  function editar(id: number, cambios: Partial<TextoIg> & { precio?: number }) {
    setResultado(null)
    setEdicion((prev) => {
      const { precio, ...t } = cambios
      const base = prev[id] ?? datos(id)
      return { ...prev, [id]: { texto: { ...base.texto, ...t }, precio: precio ?? base.precio } }
    })
  }

  const listos: Elegido[] = textos.data ? orden.map((id) => {
    const c = porId.get(id)!
    const d = datos(id)
    return { producto_id: id, codigo: c.p.codigo, precio: d.precio, tallas: c.tallas, texto: d.texto }
  }) : []
  const conMarca = listos.map((e) => ({ e, marca: marcaEnTexto(e.texto) })).filter((x) => x.marca)

  async function generar() {
    if (!listos.length) return
    setResultado(null)
    setAnotado(false)
    try {
      setAvance('Guardando los textos…')
      await guardarTextosIg(listos.map((e) => ({ ...e.texto, producto_id: e.producto_id, alt: e.texto.alt?.trim() || null })))
      qc.invalidateQueries({ queryKey: clavesPublicar.textos })
      await D.prepararFuentes()

      const portadas: ImageBitmap[] = []
      const publicaciones: Resultado['publicaciones'] = []
      for (const [i, e] of listos.entries()) {
        setAvance(`Publicación ${i + 1} de ${listos.length}…`)
        const urls = porId.get(e.producto_id)!.fotos
        const bm = await Promise.all(urls.map(D.cargar))
        portadas.push(bm[0])
        const posts = await Promise.all(bm.map((b) => D.publicacion(b, e.precio)))
        const n = i + 3
        const nombres = ['1_portada', '2_lado', '3_otro-lado', '4_suela']
        const fotosPost = await Promise.all(posts.map((c, k) => D.aArchivo(c, `${n}_${nombres[k]}.jpg`)))
        const rojas = [
          await D.aArchivo(await D.historiaZapato(temaZapato, null, e.tallas), `historia_${n}_FONDO.jpg`),
          await D.aArchivo(await D.historiaZapato(temaZapato, posts[0], e.tallas), `historia_${n}_COMPLETA.jpg`),
        ]
        publicaciones.push({ e, fotos: fotosPost.map(pieza), rojas: rojas.map(pieza), texto: descripcion(e) })
      }

      setAvance('Historias del día…')
      const mejores = [...listos].reverse() // el mejor primero
      const fotosMejores = [...portadas].reverse()
      const dia = [
        pieza(await D.aArchivo(await jpg('/publicar/temporada.webp'), '1_historia_temporada.jpg')),
        pieza(await D.aArchivo(await D.historiaCollage(temaZapato, fotosMejores.slice(0, 3)), '2_historia_collage.jpg')),
      ]

      setAvance('Anuncio…')
      const desde = Math.min(...listos.map((e) => e.precio))
      const carrusel = [
        await D.aArchivo(D.anuncioCuadricula(fotosMejores), 'anuncio_1_collage.jpg'),
        ...(await Promise.all(fotosMejores.map((f, k) => D.aArchivo(D.fotoLimpia(f), `anuncio_${k + 2}.jpg`)))),
      ]
      const verdes = [await D.aArchivo(await D.historiaAnuncio(temaAnuncio, fotosMejores, desde), 'anuncio_historia_0.jpg')]
      for (const [k, e] of mejores.entries()) {
        const post = await D.publicacion(fotosMejores[k], e.precio)
        verdes.push(await D.aArchivo(await D.historiaZapato(temaAnuncio, null, e.tallas), `anuncio_historia_${k + 1}_FONDO.jpg`))
        verdes.push(await D.aArchivo(await D.historiaZapato(temaAnuncio, post, e.tallas), `anuncio_historia_${k + 1}_COMPLETA.jpg`))
      }
      const comoComprar = pieza(await D.aArchivo(await jpg('/publicar/como-comprar.jpg'), 'como-comprar.jpg'))

      setResultado({
        dia, publicaciones, comoComprar,
        anuncio: {
          carrusel: carrusel.map(pieza), verdes: verdes.map(pieza),
          texto: descripcionAnuncio(desde), publicidad: textoPublicidad(desde), alt: altAnuncio(mejores),
        },
      })
      setTimeout(() => document.getElementById('resultado')?.scrollIntoView({ behavior: 'smooth' }), 50)
    } catch (e) {
      toast.error('No se pudieron generar las imágenes', { description: mensajeError(e) })
    } finally {
      setAvance(null)
    }
  }

  async function anotar() {
    try {
      await registrar.mutateAsync(listos.map((e) => ({ producto_id: e.producto_id, precio: e.precio, fecha: hoy })))
      setAnotado(true)
      toast.success(`Listo: ${listos.length} modelos anotados como publicados hoy`)
    } catch (e) { toast.error(mensajeError(e)) }
  }

  const visibles = busca.trim()
    ? candidatos.filter((c) => normalizar(`${c.p.codigo} ${c.p.nombre} ${c.p.marca}`).includes(normalizar(busca.trim())))
    : todos ? candidatos
    : [...candidatos.slice(0, 24), ...candidatos.slice(24).filter((c) => seleccion.includes(c.p.id))]

  const cargando = inventario.isLoading || fotos.isLoading || ventas.isLoading || ultimas.isLoading || textos.isLoading
  const error = inventario.error || fotos.error || ventas.error || ultimas.error || textos.error

  return (
    <div className="grid gap-5">
      <PageHeader title="Publicar en Instagram"
        description="Elige los modelos, revisa sus textos y genera las fotos, historias y anuncio del día para guardarlas en el teléfono." />

      {error ? <Empty icon={TriangleAlert} title="No se pudo cargar" description={mensajeError(error)} />
        : cargando ? <Skeleton className="h-64" />
        : !candidatos.length ? <Empty icon={ImageDown} title="No hay modelos listos" description="Se necesitan modelos con existencia y sus 4 fotos (pestaña Fotos de cada producto)." />
        : (
          <>
            <Card className="grid gap-4 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="grid gap-0.5">
                  <h2 className="font-semibold">1. Modelos</h2>
                  <p className="text-sm text-muted-foreground">
                    Sugeridos: más tallas disponibles y de las líneas que más se venden. Los publicados en los últimos {DIAS_DESCANSO} días van al final.
                  </p>
                </div>
                <Segmented value={cuantas} onChange={(v) => { setCuantas(v); setElegidos(null); setResultado(null) }}
                  options={[{ value: '3', label: '3 publicaciones' }, { value: '4', label: '4 publicaciones' }]} />
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por código, nombre o marca" className="pl-9" type="search" />
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {visibles.map((c) => {
                  const marcado = seleccion.includes(c.p.id)
                  const reciente = c.dias !== null && c.dias < DIAS_DESCANSO
                  return (
                    <li key={c.p.id}>
                      <button type="button" onClick={() => alternar(c.p.id)} aria-pressed={marcado}
                        className={cn('flex w-full cursor-pointer items-center gap-3 rounded-xl border p-2 text-left transition-colors',
                          marcado ? 'border-accent bg-accent/8' : 'border-border hover:bg-muted')}>
                        <FotoProducto src={c.fotos[0]} alt={c.p.nombre} className="size-16 shrink-0 rounded-lg" />
                        <div className="grid min-w-0 flex-1 gap-1">
                          <p className="truncate text-sm font-medium">{c.p.nombre} <span className="text-muted-foreground">· {c.p.marca}</span></p>
                          <p className="text-xs text-muted-foreground">Tallas {c.tallas.join(' · ')}</p>
                          <div className="flex flex-wrap gap-1">
                            {c.ventasFamilia > 0 && <Badge tone="success">{c.ventasFamilia} vendidos en su línea</Badge>}
                            {c.ultima
                              ? <Badge tone={reciente ? 'warning' : 'neutral'}>{c.dias === 0 ? 'Publicado hoy' : `Publicado hace ${c.dias} d`}</Badge>
                              : <Badge tone="outline">Nunca publicado</Badge>}
                          </div>
                        </div>
                        <span className={cn('grid size-6 shrink-0 place-items-center rounded-full border', marcado ? 'border-accent bg-accent text-accent-foreground' : 'border-border')}>
                          {marcado && <Check className="size-4" />}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
              {!busca && !todos && candidatos.length > 24 && (
                <Button variant="ghost" onClick={() => setTodos(true)}><ChevronDown /> Ver todos ({candidatos.length})</Button>
              )}
              {busca && !visibles.length && <p className="text-sm text-muted-foreground">No hay modelos con ese nombre que tengan existencia y sus 4 fotos.</p>}
            </Card>

            {listos.length > 0 && (
              <Card className="grid gap-4 p-4">
                <div className="grid gap-0.5">
                  <h2 className="font-semibold">2. Textos y precio (en orden de subida)</h2>
                  <p className="text-sm text-muted-foreground">Sin marca ni nombre del modelo: solo tipo, material y color. Se guardan para la próxima vez.</p>
                </div>
                {listos.map((e, i) => {
                  const c = porId.get(e.producto_id)!
                  const marca = marcaEnTexto(e.texto)
                  return (
                    <div key={e.producto_id} className="grid gap-3 rounded-xl border border-border p-3">
                      <div className="flex items-center gap-3">
                        <FotoProducto src={c.fotos[0]} alt={c.p.nombre} className="size-12 shrink-0 rounded-lg" />
                        <p className="min-w-0 flex-1 truncate text-sm font-medium">{i + 1}. {c.p.nombre} <span className="text-muted-foreground">· {c.p.codigo}</span></p>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-[1fr_6rem_7rem]">
                        <Field label="Título">
                          <Input value={e.texto.titulo} maxLength={80} onChange={(ev) => editar(e.producto_id, { titulo: ev.target.value })} placeholder="Tenis de plataforma · Blanco con rosa" />
                        </Field>
                        <Field label="Emoji"><Input value={e.texto.emoji ?? ''} maxLength={16} onChange={(ev) => editar(e.producto_id, { emoji: ev.target.value })} /></Field>
                        <Field label="Precio (Q)">
                          <Input type="number" inputMode="numeric" min={0} value={e.precio}
                            onChange={(ev) => editar(e.producto_id, { precio: Math.max(0, Math.round(Number(ev.target.value) || 0)) })} />
                        </Field>
                      </div>
                      <Field label="Detalle"><Input value={e.texto.detalle ?? ''} maxLength={200} onChange={(ev) => editar(e.producto_id, { detalle: ev.target.value })} placeholder="Piel sintética · Suela alta · Originales y nuevos ✨" /></Field>
                      <Field label="Texto alternativo" hint="Va en Configuración avanzada → Accesibilidad.">
                        <Input value={e.texto.alt ?? ''} maxLength={300} onChange={(ev) => editar(e.producto_id, { alt: ev.target.value })} placeholder="Tenis blancos de plataforma con detalles rosa, vista lateral." />
                      </Field>
                      <Field label="Hashtags"><Input value={e.texto.hashtags ?? ''} maxLength={200} onChange={(ev) => editar(e.producto_id, { hashtags: ev.target.value })} /></Field>
                      {marca && <p className="flex items-center gap-1.5 text-sm text-danger"><TriangleAlert className="size-4" /> Quita «{marca}»: no se escribe la marca ni el modelo.</p>}
                    </div>
                  )
                })}
                <div className="grid gap-3 sm:grid-cols-2">
                  <ElegirTema titulo="Historias de cada zapato y collage" valor={temaZapato} onChange={(t) => { setTemaZapato(t); setResultado(null) }} />
                  <ElegirTema titulo="Historias del anuncio" valor={temaAnuncio} onChange={(t) => { setTemaAnuncio(t); setResultado(null) }} />
                </div>
                <Button variant="accent" size="lg" onClick={generar} loading={!!avance} disabled={!!conMarca.length || !!avance}>
                  <Sparkles /> {avance ?? `Generar ${listos.length} publicaciones, historias y anuncio`}
                </Button>
              </Card>
            )}

            {resultado && (
              <div id="resultado" className="grid gap-4 scroll-mt-20">
                <h2 className="text-lg font-semibold">3. Para subir hoy</h2>

                <Seccion titulo="Historias (primero)" descripcion="Súbelas antes de las publicaciones.">
                  <Galeria piezas={resultado.dia} vertical />
                  <Guardar piezas={resultado.dia} etiqueta="Guardar 2 historias" />
                </Seccion>

                {resultado.publicaciones.map(({ e, fotos: f, texto }, i) => (
                  <Seccion key={e.producto_id} titulo={`Publicación ${i + 1}: ${e.texto.titulo}`}
                    descripcion={i === resultado.publicaciones.length - 1 ? 'Va de última: queda de primera en el perfil.' : 'Carrusel de 4 fotos, formato vertical 4:5.'}>
                    <Galeria piezas={f} />
                    <div className="flex flex-wrap gap-2">
                      <Guardar piezas={f} etiqueta="Guardar 4 fotos" />
                      <Copiar texto={texto} etiqueta="Copiar descripción" />
                      {e.texto.alt && <Copiar texto={e.texto.alt} etiqueta="Copiar texto alternativo" />}
                    </div>
                  </Seccion>
                ))}

                <Seccion titulo={`Historias de cada zapato (${D.temas[temaZapato].nombre.toLowerCase()})`} descripcion="FONDO: comparte la publicación encima. COMPLETA: úsala con sticker de enlace.">
                  <Galeria piezas={resultado.publicaciones.flatMap((p) => p.rojas)} vertical />
                  <Guardar piezas={resultado.publicaciones.flatMap((p) => p.rojas)} etiqueta="Guardar historias" />
                </Seccion>

                <Seccion titulo="Anuncio" descripcion="Súbela de última y promociónala: objetivo Mensajes → Instagram, botón Enviar mensaje." icono={Megaphone}>
                  <Galeria piezas={resultado.anuncio.carrusel} />
                  <div className="flex flex-wrap gap-2">
                    <Guardar piezas={resultado.anuncio.carrusel} etiqueta={`Guardar ${resultado.anuncio.carrusel.length} fotos`} />
                    <Copiar texto={resultado.anuncio.texto} etiqueta="Copiar descripción" />
                    <Copiar texto={resultado.anuncio.alt} etiqueta="Copiar texto alternativo" />
                    <Copiar texto={resultado.anuncio.publicidad} etiqueta="Copiar texto del anuncio" />
                  </div>
                  <p className="text-sm font-medium">Historias del anuncio ({D.temas[temaAnuncio].nombre.toLowerCase()})</p>
                  <Galeria piezas={resultado.anuncio.verdes} vertical />
                  <Guardar piezas={resultado.anuncio.verdes} etiqueta="Guardar historias del anuncio" />
                </Seccion>

                <Seccion titulo="Cómo comprar (opcional)">
                  <Galeria piezas={[resultado.comoComprar]} />
                  <Guardar piezas={[resultado.comoComprar]} etiqueta="Guardar" />
                </Seccion>

                <Card className="grid gap-3 p-4">
                  <p className="text-sm">Cuando termines de publicar, anótalo: así la app sabe la fecha y no te los vuelve a sugerir en {DIAS_DESCANSO} días.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant={anotado ? 'secondary' : 'primary'} onClick={anotar} loading={registrar.isPending} disabled={anotado}>
                      <Check /> {anotado ? 'Anotados como publicados hoy' : 'Ya los publiqué: anotar hoy'}
                    </Button>
                    {!puedeCompartirArchivos() && <DescargarZip resultado={resultado} />}
                    <Button variant="ghost" onClick={generar} disabled={!!avance}><RefreshCw /> Volver a generar</Button>
                  </div>
                </Card>
              </div>
            )}
          </>
        )}
    </div>
  )
}

async function jpg(ruta: string) {
  const img = await D.cargar(ruta)
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  c.getContext('2d')!.drawImage(img, 0, 0)
  return c
}

function ElegirTema({ titulo, valor, onChange }: { titulo: string; valor: D.Tema; onChange: (t: D.Tema) => void }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">{titulo}: <span className="text-muted-foreground">{D.temas[valor].nombre}</span></legend>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(Object.keys(D.temas) as D.Tema[]).map((t) => (
          <button key={t} type="button" onClick={() => onChange(t)} aria-pressed={valor === t} aria-label={D.temas[t].nombre}
            className={cn('shrink-0 cursor-pointer overflow-hidden rounded-lg border-2 transition-colors', valor === t ? 'border-accent' : 'border-transparent opacity-80 hover:opacity-100')}>
            <img src={`/publicar/muestra-${t}.webp`} alt="" className="h-24 w-[54px] object-cover" />
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Seccion({ titulo, descripcion: desc, icono: Icono, children }: { titulo: string; descripcion?: string; icono?: typeof Megaphone; children: React.ReactNode }) {
  return (
    <Card className="grid gap-3 p-4">
      <div className="grid gap-0.5">
        <h3 className="flex items-center gap-2 font-semibold">{Icono && <Icono className="size-4" />}{titulo}</h3>
        {desc && <p className="text-sm text-muted-foreground">{desc}</p>}
      </div>
      {children}
    </Card>
  )
}

function Galeria({ piezas, vertical }: { piezas: Pieza[]; vertical?: boolean }) {
  return (
    <ul className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
      {piezas.map((p) => (
        <li key={p.url} className="shrink-0 snap-start">
          <img src={p.url} alt={p.nombre} className={cn('rounded-lg border border-border object-cover', vertical ? 'h-56 w-auto' : 'h-48 w-auto')} />
        </li>
      ))}
    </ul>
  )
}

/** En el teléfono abre el menú de compartir ("Guardar imágenes" las manda a Fotos); en la computadora las descarga. */
function Guardar({ piezas, etiqueta }: { piezas: Pieza[]; etiqueta: string }) {
  const [ocupado, setOcupado] = useState(false)
  async function guardar() {
    setOcupado(true)
    try {
      const archivos = piezas.map((p) => p.archivo)
      if (puedeCompartirArchivos() && await compartir({ files: archivos })) return
      if (puedeCompartirArchivos() && esIOS()) return // canceló el menú
      for (const p of piezas) {
        const a = document.createElement('a')
        a.href = p.url
        a.download = p.nombre
        a.click()
        await new Promise((r) => setTimeout(r, 250))
      }
    } finally { setOcupado(false) }
  }
  return <Button variant="outline" onClick={guardar} loading={ocupado}><Download /> {etiqueta}</Button>
}

function Copiar({ texto, etiqueta }: { texto: string; etiqueta: string }) {
  const [listo, setListo] = useState(false)
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      setListo(true)
      toast.success('Copiado')
      setTimeout(() => setListo(false), 2000)
    } catch { toast.error('No se pudo copiar') }
  }
  return <Button variant="outline" onClick={copiar}>{listo ? <Check /> : <ClipboardCopy />} {etiqueta}</Button>
}

/** En la computadora: todo en un ZIP con carpetas, igual que en ZAPATOS/publicaciones. */
function DescargarZip({ resultado }: { resultado: Resultado }) {
  const [ocupado, setOcupado] = useState(false)
  async function descargar() {
    setOcupado(true)
    try {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      const dia = hoyGT()
      resultado.dia.forEach((p) => zip.file(`historias/${p.nombre}`, p.archivo))
      resultado.publicaciones.forEach(({ e, fotos, rojas, texto }, i) => {
        const carpeta = `${i + 3}_publicacion_${e.codigo.replace(/[^\w-]/g, '_')}`
        fotos.forEach((p) => zip.file(`${carpeta}/${p.nombre}`, p.archivo))
        zip.file(`${carpeta}/texto.txt`, `${texto}\n\n--- Texto alternativo ---\n${e.texto.alt ?? ''}\n`)
        rojas.forEach((p) => zip.file(`historias/${p.nombre}`, p.archivo))
      })
      resultado.anuncio.carrusel.forEach((p) => zip.file(`anuncio/${p.nombre}`, p.archivo))
      resultado.anuncio.verdes.forEach((p) => zip.file(`anuncio/historias/${p.nombre}`, p.archivo))
      zip.file('anuncio/texto.txt', `${resultado.anuncio.texto}\n\n--- Texto alternativo ---\n${resultado.anuncio.alt}\n\n=== Para el anuncio ===\n${resultado.anuncio.publicidad}\n`)
      zip.file(resultado.comoComprar.nombre, resultado.comoComprar.archivo)
      const blob = await zip.generateAsync({ type: 'blob' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `publicaciones-${dia}.zip`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    } catch (e) { toast.error(mensajeError(e)) } finally { setOcupado(false) }
  }
  return <Button variant="outline" onClick={descargar} loading={ocupado}><Download /> Descargar todo (ZIP)</Button>
}
