// Página pública del catálogo (lo que abre la clienta con su enlace).
// Va aparte de la aplicación: no carga inventario, ventas ni inicio de sesión.
// Solo llama a la función catalogo_publico(token), que devuelve fotos, nombre, marca, código y talla.
import { ChevronLeft, ChevronRight, Footprints, LinkIcon, MessageCircle, Truck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/config'
import type { CatalogoPublico } from '@/lib/types'
import { cn, q, talla } from '@/lib/utils'
import '../index.css'

const INSTAGRAM = 'https://ig.me/m/zapatongt'
type Modelo = CatalogoPublico['productos'][number]

const token = /^\/c\/([0-9a-f]{32})\/?$/.exec(location.pathname)?.[1] ?? null

async function cargar(): Promise<CatalogoPublico | null> {
  if (!token) return null
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/catalogo_publico`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: token }),
    referrerPolicy: 'no-referrer',
  })
  if (!r.ok) throw new Error(String(r.status))
  const d = (await r.json()) as CatalogoPublico | null
  if (!d) return null
  return {
    ...d,
    tallas: d.tallas.map(Number),
    productos: d.productos.map((p) => ({ ...p, tallas: p.tallas.map(Number), precio: p.precio == null ? undefined : Number(p.precio) })),
  }
}

const fHora = new Intl.DateTimeFormat('es-GT', { timeZone: 'America/Guatemala', hour: 'numeric', minute: '2-digit' })

const listaTallas = (ts: number[]) => {
  const t = ts.map(talla)
  return t.length > 1 ? `${t.slice(0, -1).join(', ')} y ${t.at(-1)}` : t[0]
}

/** Fotos deslizables con el dedo (y flechas en computadora). */
function Carrusel({ fotos, alt, inicio = 0, onTocar, onCambio, className, ajustar }: {
  fotos: string[]; alt: string; inicio?: number; onTocar?: (i: number) => void; onCambio?: (i: number) => void
  className?: string; ajustar?: boolean
}) {
  const caja = useRef<HTMLDivElement>(null)
  const [actual, setActual] = useState(inicio)
  useEffect(() => {
    const c = caja.current
    if (c && inicio) c.scrollTo({ left: c.clientWidth * inicio, behavior: 'instant' })
  }, [inicio])

  const ir = (i: number) => caja.current?.scrollTo({ left: caja.current.clientWidth * i, behavior: 'smooth' })
  const flecha = 'absolute top-1/2 hidden size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-white/90 text-neutral-800 shadow-md hover:bg-white disabled:opacity-0 [@media(hover:hover)]:grid'

  return (
    <div className={cn('relative', className)}>
      <div ref={caja}
        onScroll={(e) => {
          const c = e.currentTarget
          const i = Math.round(c.scrollLeft / c.clientWidth)
          if (i !== actual) { setActual(i); onCambio?.(i) }
        }}
        className="scrollbar-none flex size-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
        {fotos.map((src, i) => (
          <img key={src} src={src} alt={`${alt}, foto ${i + 1} de ${fotos.length}`} draggable={false}
            loading={i === 0 && !inicio ? 'eager' : 'lazy'} decoding="async" onClick={() => onTocar?.(i)}
            className={cn('size-full shrink-0 snap-center', ajustar ? 'object-contain' : 'object-cover', onTocar && 'cursor-zoom-in')} />
        ))}
      </div>
      {fotos.length > 1 && <>
        <button type="button" aria-label="Foto anterior" disabled={actual === 0} onClick={() => ir(actual - 1)} className={cn(flecha, 'left-2')}><ChevronLeft className="size-5" /></button>
        <button type="button" aria-label="Foto siguiente" disabled={actual === fotos.length - 1} onClick={() => ir(actual + 1)} className={cn(flecha, 'right-2')}><ChevronRight className="size-5" /></button>
        <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5">
          {fotos.map((_, i) => (
            <span key={i} className={cn('size-1.5 rounded-full shadow-sm transition-colors', i === actual ? 'bg-neutral-800' : 'bg-neutral-800/25')} />
          ))}
        </div>
      </>}
    </div>
  )
}

function Tarjeta({ m, variasTallas, onAbrir }: { m: Modelo; variasTallas: boolean; onAbrir: (i: number) => void }) {
  return (
    <li className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
      <Carrusel fotos={m.fotos} alt={`${m.nombre} (${m.marca})`} onTocar={onAbrir} className="aspect-square bg-[#eaeaea]" />
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{m.nombre}</p>
          <p className="truncate text-xs text-muted-foreground">{m.marca} · {m.codigo}</p>
        </div>
        {m.precio != null && <p className="tabular text-sm font-semibold">{q(m.precio)}</p>}
        {variasTallas && (
          <p className="flex w-full flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            Talla
            {m.tallas.map((t) => <span key={t} className="tabular rounded-md bg-muted px-1.5 py-0.5 font-medium text-foreground">{talla(t)}</span>)}
          </p>
        )}
      </div>
    </li>
  )
}

function Visor({ m, inicio, onCerrar }: { m: Modelo; inicio: number; onCerrar: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    document.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = '' }
  }, [onCerrar])
  return (
    <div role="dialog" aria-modal="true" aria-label={`Fotos de ${m.nombre}`} className="fixed inset-0 z-50 flex flex-col bg-black/90">
      <div className="pt-safe px-safe flex h-14 shrink-0 items-center justify-between text-white">
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold">{m.nombre}</p>
          <p className="truncate text-xs text-white/70">{m.marca} · {m.codigo}</p>
        </div>
        <button type="button" onClick={onCerrar} aria-label="Cerrar" autoFocus className="grid size-10 cursor-pointer place-items-center rounded-full hover:bg-white/15"><X className="size-5" /></button>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center pb-6" onClick={(e) => e.target === e.currentTarget && onCerrar()}>
        <Carrusel fotos={m.fotos} alt={`${m.nombre} (${m.marca})`} inicio={inicio} ajustar className="aspect-square max-h-full w-full max-w-[min(100vw,80dvh)]" />
      </div>
    </div>
  )
}

function Mensaje({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-14 text-center">
      <div className="grid size-12 place-items-center rounded-full bg-muted text-muted-foreground"><LinkIcon className="size-6" /></div>
      <p className="font-semibold">{titulo}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{children}</p>
      <a href={INSTAGRAM} rel="noreferrer" className="mt-1 inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground">
        <MessageCircle className="size-4" /> Escribirnos por Instagram
      </a>
    </div>
  )
}

function Pagina() {
  const [estado, setEstado] = useState<{ fase: 'cargando' | 'error' | 'no' } | { fase: 'ok'; datos: CatalogoPublico }>({ fase: 'cargando' })
  const [visor, setVisor] = useState<{ m: Modelo; i: number } | null>(null)

  useEffect(() => {
    cargar().then((d) => setEstado(d ? { fase: 'ok', datos: d } : { fase: 'no' }), () => setEstado({ fase: 'error' }))
  }, [])

  const datos = estado.fase === 'ok' ? estado.datos : null
  const n = datos?.productos.length ?? 0

  return (
    <div className="mx-auto min-h-dvh w-full max-w-6xl px-4 pb-28 sm:px-6">
      <header className="pt-safe">
        <div className="flex items-center gap-2.5 py-4">
          <div className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm"><Footprints className="size-5" /></div>
          <div className="leading-tight">
            <p className="text-sm font-bold tracking-tight">ZAPATON GT</p>
            <p className="text-xs text-muted-foreground">@zapatongt</p>
          </div>
        </div>
      </header>

      {estado.fase === 'cargando' && (
        <ul className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="Cargando">
          {Array.from({ length: 6 }, (_, i) => <li key={i} className="aspect-[5/6] animate-pulse rounded-2xl bg-muted" />)}
        </ul>
      )}

      {estado.fase === 'no' && (
        <Mensaje titulo="Este enlace ya no está disponible">Venció o fue desactivado. Pídenos uno nuevo por mensaje y te lo mandamos con gusto.</Mensaje>
      )}
      {estado.fase === 'error' && (
        <Mensaje titulo="No se pudo cargar">Revisa tu conexión a internet y vuelve a abrir el enlace.</Mensaje>
      )}

      {datos && (
        <main className="grid gap-5">
          <div className="grid gap-1.5">
            <h1 className="text-2xl font-semibold tracking-tight">Disponibles en talla {listaTallas(datos.tallas)}</h1>
            <p className="text-sm text-muted-foreground">
              {n === 0 ? 'Sin modelos por ahora' : `${n} ${n === 1 ? 'modelo' : 'modelos'}`} · desliza cada foto para ver más ángulos
            </p>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Truck className="size-4" /> Envíos a todo el país</p>
          </div>

          {n === 0 ? (
            <Mensaje titulo={`Por ahora no hay pares en talla ${listaTallas(datos.tallas)}`}>Escríbenos y te avisamos cuando entren nuevos modelos en tu talla.</Mensaje>
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {datos.productos.map((m) => (
                <Tarjeta key={m.ref} m={m} variasTallas={datos.tallas.length > 1} onAbrir={(i) => setVisor({ m, i })} />
              ))}
            </ul>
          )}

          <p className="text-center text-xs text-muted-foreground">
            La disponibilidad se actualiza sola: si un par se vende, deja de aparecer aquí.
            <br />Este enlace es temporal: funciona hasta las {fHora.format(new Date(datos.expira))}
          </p>
          <footer className="grid gap-1 border-t border-border pt-4 text-center text-[11px] leading-relaxed text-muted-foreground">
            <p className="font-medium">© {new Date().getFullYear()} ZAPATON GT. Todos los derechos reservados.</p>
            <p>
              Las fotografías y el contenido de esta página son propiedad de ZAPATON GT. Queda prohibido copiarlas, descargarlas,
              reproducirlas, publicarlas o usarlas con cualquier fin sin autorización previa y por escrito.
              Este enlace es personal: no lo compartas.
            </p>
          </footer>
        </main>
      )}

      {datos && n > 0 && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <p className="text-sm leading-snug"><strong>¿Te gustó alguno?</strong> <span className="text-muted-foreground">Mándanos el nombre o el código, o una captura.</span></p>
            <a href={INSTAGRAM} rel="noreferrer" className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground shadow-sm">
              <MessageCircle className="size-4" /> Escribir
            </a>
          </div>
        </div>
      )}

      {visor && <Visor m={visor.m} inicio={visor.i} onCerrar={() => setVisor(null)} />}
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<Pagina />)
