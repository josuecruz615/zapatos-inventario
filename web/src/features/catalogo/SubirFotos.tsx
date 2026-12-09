import { useQueryClient } from '@tanstack/react-query'
import { FolderUp, Images } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Switch } from '@/components/ui/form'
import { clavesCatalogo, guardarFotoCatalogo, useFotosCatalogo, useInventario } from '@/lib/api'
import { mensajeError } from '@/lib/utils'

/** "CODIGO 1 portada.jpg" → código y número de foto (así salen de la herramienta de fotos). */
const patron = /^(.+?)\s+([1-8])\s+[^\s.]+\.(jpe?g|png|webp)$/i
const MAX_BYTES = 6 * 1024 * 1024

type Resultado = { subidas: number; yaEstaban: number; sinExistencia: number; sinProducto: string[]; fallidas: number }

/** Sube en bloque las fotos del catálogo, emparejándolas con cada producto por el nombre del archivo. */
export function SubirFotos({ open, onClose }: { open: boolean; onClose: () => void }) {
  const qc = useQueryClient()
  const inventario = useInventario()
  const fotos = useFotosCatalogo()
  const carpeta = useRef<HTMLInputElement>(null)
  const sueltas = useRef<HTMLInputElement>(null)
  const [reemplazar, setReemplazar] = useState(false)
  const [soloDisponibles, setSoloDisponibles] = useState(true)
  const [avance, setAvance] = useState<{ hechas: number; total: number } | null>(null)
  const [resultado, setResultado] = useState<Resultado | null>(null)

  async function procesar(lista: FileList | null) {
    const todos = [...(lista ?? [])]
    if (!todos.length || !inventario.data || !fotos.data) return
    setResultado(null)

    // Si se eligió una carpeta grande, solo cuentan las fotos ya preparadas (carpetas "publicaciones").
    const enPublicaciones = todos.filter((f) => /(^|\/)publicaciones\//i.test(f.webkitRelativePath))
    const candidatos = (enPublicaciones.length ? enPublicaciones : todos).filter((f) => patron.test(f.name) && f.size <= MAX_BYTES)

    const porCodigo = new Map(inventario.data.map((p) => [p.codigo.toUpperCase(), p]))
    const res: Resultado = { subidas: 0, yaEstaban: 0, sinExistencia: 0, sinProducto: [], fallidas: 0 }
    const sinProducto = new Set<string>()
    const cola: { archivo: File; productoId: number; orden: number; anterior?: string }[] = []
    for (const archivo of candidatos) {
      const [, codigo, orden] = patron.exec(archivo.name)!
      const p = porCodigo.get(codigo.trim().toUpperCase())
      if (!p) { sinProducto.add(codigo.trim()); continue }
      if (soloDisponibles && (!p.activo || p.existencia_total <= 0)) { res.sinExistencia++; continue }
      const anterior = fotos.data.get(p.id)?.find((f) => f.orden === Number(orden))?.url
      if (anterior && !reemplazar) { res.yaEstaban++; continue }
      cola.push({ archivo, productoId: p.id, orden: Number(orden), anterior })
    }
    res.sinProducto = [...sinProducto].sort()

    if (!candidatos.length) {
      toast.error('No encontré fotos con nombre "CODIGO 1 portada.jpg"', { description: 'Elige la carpeta "publicaciones" de una marca o la carpeta "fotos" completa.' })
      return
    }

    const total = cola.length
    setAvance({ hechas: 0, total })
    let hechas = 0
    let ultimoError: unknown
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let t = cola.shift(); t; t = cola.shift()) {
        try {
          await guardarFotoCatalogo(t.productoId, t.orden, t.archivo, t.anterior)
          res.subidas++
        } catch (e) {
          res.fallidas++
          ultimoError = e
        }
        setAvance({ hechas: ++hechas, total })
      }
    }))
    setAvance(null)
    setResultado(res)
    qc.invalidateQueries({ queryKey: clavesCatalogo.fotos })
    if (res.fallidas) toast.error(`${res.fallidas} fotos no se pudieron subir`, { description: mensajeError(ultimoError) })
    else if (res.subidas) toast.success(`${res.subidas} fotos subidas`)
  }

  const ocupado = !!avance
  const listo = !!inventario.data && !!fotos.data

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !ocupado && onClose()} title="Subir fotos del catálogo"
      description="Las 4 fotos de cada modelo que verán las clientas.">
      <div className="grid gap-4">
        <p className="text-sm text-muted-foreground">
          Elige la carpeta <strong className="text-foreground">fotos</strong> (o la carpeta <strong className="text-foreground">publicaciones</strong> de una marca).
          Cada foto se asigna sola a su modelo por el nombre del archivo, por ejemplo <code className="rounded bg-muted px-1 py-0.5 text-xs">A1158C 1 portada.jpg</code>.
          Se guardan con un nombre al azar, así la dirección de la foto no muestra el código.
        </p>

        <Switch checked={soloDisponibles} onChange={setSoloDisponibles} label="Solo modelos con existencia"
          description="Apagado: sube también las fotos de modelos agotados o archivados." />
        <Switch checked={reemplazar} onChange={setReemplazar} label="Reemplazar las que ya están"
          description="Apagado: solo se suben las que faltan." />

        <input ref={carpeta} type="file" multiple hidden accept="image/*"
          {...{ webkitdirectory: '', directory: '' }}
          onChange={(e) => { procesar(e.target.files); e.target.value = '' }} />
        <input ref={sueltas} type="file" multiple hidden accept="image/jpeg,image/png,image/webp"
          onChange={(e) => { procesar(e.target.files); e.target.value = '' }} />

        <div className="grid gap-2 sm:grid-cols-2">
          <Button variant="accent" onClick={() => carpeta.current?.click()} disabled={ocupado || !listo}><FolderUp /> Elegir carpeta</Button>
          <Button variant="outline" onClick={() => sueltas.current?.click()} disabled={ocupado || !listo}><Images /> Elegir fotos sueltas</Button>
        </div>

        {avance && (
          <div className="grid gap-2" role="status">
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${avance.total ? (avance.hechas / avance.total) * 100 : 100}%` }} />
            </div>
            <p className="tabular text-sm text-muted-foreground">Subiendo {avance.hechas} de {avance.total}… no cierres esta ventana.</p>
          </div>
        )}

        {resultado && (
          <div className="grid gap-1 rounded-xl border border-border p-3 text-sm">
            <p><strong>{resultado.subidas}</strong> fotos subidas{resultado.yaEstaban ? ` · ${resultado.yaEstaban} ya estaban` : ''}{resultado.sinExistencia ? ` · ${resultado.sinExistencia} de modelos sin existencia (omitidas)` : ''}{resultado.fallidas ? ` · ${resultado.fallidas} con error` : ''}</p>
            {resultado.sinProducto.length > 0 && (
              <p className="text-muted-foreground">
                Sin producto con ese código ({resultado.sinProducto.length}): {resultado.sinProducto.slice(0, 12).join(', ')}{resultado.sinProducto.length > 12 ? '…' : ''}
              </p>
            )}
          </div>
        )}
      </div>
    </Dialog>
  )
}
