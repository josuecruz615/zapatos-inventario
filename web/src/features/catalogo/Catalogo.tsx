import { Ban, Copy, ExternalLink, Eye, ImageUp, Link2, Lock, Share2, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/dialog'
import { Input, Switch } from '@/components/ui/form'
import { Badge, Card, Chip, Empty, PageHeader, Segmented, Skeleton } from '@/components/ui/misc'
import { useCatalogos, useCrearCatalogo, useEliminarCatalogo, useFotosCatalogo, useInventario, useRevocarCatalogo } from '@/lib/api'
import { enlaceCatalogo } from '@/lib/config'
import { compartir } from '@/lib/dispositivo'
import type { Catalogo as Enlace } from '@/lib/types'
import { fechaHora, mensajeError, talla, ZONA } from '@/lib/utils'
import { SubirFotos } from './SubirFotos'

// La base de datos no acepta enlaces de más de 6 horas.
const vigencias = [
  { value: '2', label: '2 horas' },
  { value: '4', label: '4 horas' },
  { value: '6', label: '6 horas' },
]

const hora = new Intl.DateTimeFormat('es-GT', { timeZone: ZONA, hour: 'numeric', minute: '2-digit' })

const listaTallas = (ts: number[]) => {
  const t = ts.map(talla)
  return t.length > 1 ? `${t.slice(0, -1).join(', ')} y ${t.at(-1)}` : t[0]
}

async function copiar(texto: string, aviso = 'Enlace copiado') {
  try {
    await navigator.clipboard.writeText(texto)
    toast.success(aviso)
  } catch {
    toast.message('Copia el enlace', { description: texto, duration: 20_000 })
  }
}

function estadoDe(c: Enlace): { activo: boolean; texto: string; tono: 'success' | 'neutral' | 'danger' } {
  if (c.revocado_at) return { activo: false, texto: 'Desactivado', tono: 'danger' }
  const falta = new Date(c.expira_at).getTime() - Date.now()
  if (falta <= 0) return { activo: false, texto: 'Vencido', tono: 'neutral' }
  const min = Math.ceil(falta / 60_000)
  const queda = min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`
  return { activo: true, texto: `Vence en ${queda} (${hora.format(new Date(c.expira_at))})`, tono: 'success' }
}

export default function Catalogo() {
  const inventario = useInventario()
  const fotos = useFotosCatalogo()
  const enlaces = useCatalogos()
  const crear = useCrearCatalogo()
  const revocar = useRevocarCatalogo()
  const eliminar = useEliminarCatalogo()
  const confirmar = useConfirm()

  const [tallas, setTallas] = useState<number[]>([])
  const [horas, setHoras] = useState('2')
  const [precio, setPrecio] = useState(false)
  const [etiqueta, setEtiqueta] = useState('')
  const [subir, setSubir] = useState(false)

  // Modelos activos con existencia, por talla.
  const disponibles = useMemo(() => {
    const porTalla = new Map<number, Set<number>>()
    for (const p of inventario.data ?? []) {
      if (!p.activo) continue
      for (const t of p.tallas) {
        if (t.existencia <= 0) continue
        if (!porTalla.has(t.talla)) porTalla.set(t.talla, new Set())
        porTalla.get(t.talla)!.add(p.id)
      }
    }
    return porTalla
  }, [inventario.data])

  const opciones = [...disponibles.keys()].sort((a, b) => a - b)
  const elegidos = useMemo(() => new Set(tallas.flatMap((t) => [...(disponibles.get(t) ?? [])])), [tallas, disponibles])
  const conExistencia = useMemo(() => new Set([...disponibles.values()].flatMap((s) => [...s])), [disponibles])
  // Solo se muestran a la clienta los modelos con sus 4 fotos (1 a 4).
  const tiene4 = (id: number) => (fotos.data?.get(id)?.filter((f) => f.orden <= 4).length ?? 0) === 4
  const completos = (ids: Set<number>) => [...ids].filter(tiene4).length
  const ocultos = elegidos.size - completos(elegidos)

  const alternar = (t: number) => setTallas((v) => (v.includes(t) ? v.filter((x) => x !== t) : [...v, t].sort((a, b) => a - b)))

  async function crearEnlace() {
    try {
      const c = await crear.mutateAsync({ tallas, mostrarPrecio: precio, etiqueta, horas: Number(horas) })
      await copiar(enlaceCatalogo(c.token), 'Enlace creado y copiado: pégalo en el chat')
      setTallas([])
      setEtiqueta('')
    } catch (e) { toast.error(mensajeError(e)) }
  }

  async function desactivar(c: Enlace) {
    const ok = await confirmar({
      titulo: '¿Desactivar este enlace?', peligro: true, confirmar: 'Desactivar',
      mensaje: 'Deja de funcionar de inmediato para cualquiera que lo tenga. No se puede volver a activar (puedes crear otro).',
    })
    if (!ok) return
    try { await revocar.mutateAsync(c.id); toast.success('Enlace desactivado') } catch (e) { toast.error(mensajeError(e)) }
  }

  async function borrar(c: Enlace) {
    try { await eliminar.mutateAsync(c.id); toast.success('Enlace eliminado') } catch (e) { toast.error(mensajeError(e)) }
  }

  async function mandar(c: Enlace) {
    const url = enlaceCatalogo(c.token)
    if (!(await compartir({ url }))) await copiar(url)
  }

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Catálogo para clientes"
        description="Crea un enlace para que una clienta vea solo lo disponible en su talla."
        actions={<Button variant="outline" onClick={() => setSubir(true)}><ImageUp /> Subir fotos</Button>}
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Card className="grid gap-5 p-4 sm:p-5">
          <div className="grid gap-2">
            <p className="text-sm font-medium">¿Qué talla pidió?</p>
            {inventario.isLoading ? <Skeleton className="h-10" /> : (
              <div className="flex flex-wrap gap-2">
                {opciones.map((t) => (
                  <Chip key={t} active={tallas.includes(t)} onClick={() => alternar(t)} className="tabular">
                    {talla(t)} <span className="text-xs opacity-60">{completos(disponibles.get(t)!)}</span>
                  </Chip>
                ))}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {tallas.length
                ? `La clienta verá ${completos(elegidos)} ${completos(elegidos) === 1 ? 'modelo' : 'modelos'} en talla ${listaTallas(tallas)}.${ocultos ? ` Hay ${ocultos} más con existencia que no se muestran porque les faltan fotos.` : ''}`
                : 'El número junto a cada talla es cuántos modelos verá la clienta (solo los que tienen sus 4 fotos). Puedes elegir más de una.'}
            </p>
          </div>

          <div className="grid gap-2">
            <p className="text-sm font-medium">¿Cuánto tiempo funciona el enlace?</p>
            <Segmented value={horas} onChange={setHoras} options={vigencias} className="w-full [&>button]:flex-1" />
            <p className="text-xs text-muted-foreground">Cuenta desde que lo creas. Al vencer deja de abrir y hay que crear otro.</p>
          </div>

          <Switch checked={precio} onChange={setPrecio} label="Mostrar precios"
            description="Apagado: solo fotos y talla. El precio lo das tú por mensaje." />

          <label className="grid gap-1.5">
            <span className="text-sm font-medium">Nota para ti (opcional)</span>
            <Input value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} maxLength={120}
              placeholder="Ej. @usuario que preguntó por talla 22" />
            <span className="text-xs text-muted-foreground">Solo la ves tú; sirve para saber a quién le mandaste cada enlace.</span>
          </label>

          <Button variant="accent" size="lg" onClick={crearEnlace} loading={crear.isPending} disabled={!tallas.length || completos(elegidos) === 0}>
            <Link2 /> Crear y copiar enlace
          </Button>

          <div className="flex gap-2.5 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
            <Lock className="mt-0.5 size-4 shrink-0" />
            <p>
              Quien abre el enlace solo ve las fotos, el nombre, la marca, el código y la talla{precio ? ', con el precio' : ''}.
              Solo aparecen los modelos con sus 4 fotos. No ve costos, cantidades, clientes ni ventas, y no puede entrar a esta aplicación.
            </p>
          </div>
        </Card>

        <div className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold">Enlaces creados</h2>
            {!fotos.isLoading && !inventario.isLoading && (
              <button type="button" onClick={() => setSubir(true)} className="cursor-pointer text-xs text-muted-foreground underline-offset-4 hover:underline">
                {completos(conExistencia)} de {conExistencia.size} modelos con sus 4 fotos
              </button>
            )}
          </div>
          {enlaces.isLoading ? <Skeleton className="h-40 rounded-2xl" />
            : enlaces.error ? <Empty icon={Link2} title="No se pudieron cargar los enlaces" description={mensajeError(enlaces.error)} />
            : !enlaces.data?.length ? (
              <Empty icon={Link2} title="Todavía no has creado enlaces"
                description="Elige la talla que te pidieron y crea el enlace. Se copia solo para que lo pegues en el chat." />
            ) : (
              <ul className="grid gap-3">
                {enlaces.data.map((c) => {
                  const e = estadoDe(c)
                  return (
                    <li key={c.id}>
                      <Card className={e.activo ? 'grid gap-3 p-4' : 'grid gap-3 p-4 opacity-70'}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold">Talla {listaTallas(c.tallas)}</p>
                            <p className="truncate text-sm text-muted-foreground">
                              {c.etiqueta ? `${c.etiqueta} · ` : ''}creado el {fechaHora(c.created_at)}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {c.mostrar_precio && <Badge tone="outline">Con precios</Badge>}
                            <Badge tone={e.tono}>{e.texto}</Badge>
                          </div>
                        </div>
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Eye className="size-3.5" />
                          {c.vistas ? `Abierto ${c.vistas} ${c.vistas === 1 ? 'vez' : 'veces'} · última: ${fechaHora(c.ultima_vista_at!)}` : 'Todavía no lo han abierto'}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {e.activo && <>
                            <Button size="sm" onClick={() => copiar(enlaceCatalogo(c.token))}><Copy /> Copiar</Button>
                            <Button size="sm" variant="outline" onClick={() => mandar(c)}><Share2 /> Compartir</Button>
                            <a href={enlaceCatalogo(c.token)} target="_blank" rel="noreferrer">
                              <Button size="sm" variant="outline"><ExternalLink /> Ver</Button>
                            </a>
                            <Button size="sm" variant="danger-ghost" onClick={() => desactivar(c)} className="ml-auto"><Ban /> Desactivar</Button>
                          </>}
                          {!e.activo && (
                            <Button size="sm" variant="ghost" onClick={() => borrar(c)} className="ml-auto text-muted-foreground"><Trash2 /> Quitar de la lista</Button>
                          )}
                        </div>
                      </Card>
                    </li>
                  )
                })}
              </ul>
            )}
        </div>
      </div>

      <SubirFotos open={subir} onClose={() => setSubir(false)} />
    </div>
  )
}
