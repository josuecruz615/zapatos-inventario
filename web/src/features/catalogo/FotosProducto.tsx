import { useQueryClient } from '@tanstack/react-query'
import { ImagePlus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Skeleton, Spinner } from '@/components/ui/misc'
import { clavesCatalogo, guardarFotoCatalogo, quitarFotoCatalogo, useFotosCatalogo } from '@/lib/api'
import type { Producto } from '@/lib/types'
import { mensajeError } from '@/lib/utils'

const vistas = ['Portada', 'Izquierdo', 'Derecho', 'Abajo']

/** Las 4 fotos que ven las clientas en el catálogo compartido. */
export function FotosProducto({ producto }: { producto: Producto }) {
  const qc = useQueryClient()
  const { data, isLoading } = useFotosCatalogo()
  const [ocupado, setOcupado] = useState<number | null>(null)
  if (isLoading) return <Skeleton className="h-40" />
  const fotos = data?.get(producto.id) ?? []

  async function hacer(orden: number, accion: () => Promise<void>, aviso: string) {
    setOcupado(orden)
    try {
      await accion()
      await qc.invalidateQueries({ queryKey: clavesCatalogo.fotos })
      toast.success(aviso)
    } catch (e) { toast.error(mensajeError(e)) } finally { setOcupado(null) }
  }

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        Estas son las fotos que ven las clientas en el catálogo que compartes.
        {fotos.filter((f) => f.orden <= 4).length < 4 && ' Mientras no estén las 4, este modelo no aparece en los enlaces.'}
      </p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {vistas.map((nombre, i) => {
          const orden = i + 1
          const foto = fotos.find((f) => f.orden === orden)
          return (
            <li key={orden} className="grid gap-1.5">
              <label className="relative grid aspect-square cursor-pointer place-items-center overflow-hidden rounded-xl border border-dashed border-border bg-muted/50 text-muted-foreground hover:bg-muted">
                {foto ? <img src={foto.url} alt={`${nombre} de ${producto.nombre}`} loading="lazy" className="size-full object-cover" />
                  : <ImagePlus className="size-6" aria-label={`Subir foto: ${nombre}`} />}
                {ocupado === orden && <span className="absolute inset-0 grid place-items-center bg-card/70"><Spinner /></span>}
                <input type="file" accept="image/*" hidden disabled={ocupado !== null}
                  onChange={(e) => {
                    const archivo = e.target.files?.[0]
                    e.target.value = ''
                    if (archivo) hacer(orden, () => guardarFotoCatalogo(producto.id, orden, archivo, foto?.url), 'Foto guardada')
                  }} />
              </label>
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium">{orden}. {nombre}</span>
                {foto && (
                  <button type="button" aria-label={`Quitar foto: ${nombre}`} disabled={ocupado !== null}
                    onClick={() => hacer(orden, () => quitarFotoCatalogo(foto), 'Foto quitada')}
                    className="grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-danger/10 hover:text-danger disabled:opacity-40">
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
