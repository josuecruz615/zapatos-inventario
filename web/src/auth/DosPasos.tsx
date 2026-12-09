import { ShieldCheck, ShieldOff } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, useConfirm } from '@/components/ui/dialog'
import { Input } from '@/components/ui/form'
import { Badge, Spinner } from '@/components/ui/misc'
import { supabase } from '@/lib/supabase'
import { useAuth } from './AuthProvider'

function mensaje(e: unknown) {
  const m = (e as { message?: string } | null)?.message ?? String(e)
  if (/factor not found/i.test(m)) return 'Ese código QR ya no es válido. Genera uno nuevo y escanéalo otra vez.'
  if (/invalid totp/i.test(m)) return 'Código incorrecto o vencido. Escribe el que aparece ahora en tu aplicación.'
  if (/rate|too many/i.test(m)) return 'Demasiados intentos. Espera un momento e intenta de nuevo.'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sin conexión. Revisa tu internet e intenta de nuevo.'
  return m
}

function CampoCodigo({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <Input value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} autoFocus={autoFocus}
      inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="000000"
      aria-label="Código de 6 dígitos" className="tabular h-12 text-center text-xl tracking-[0.4em]" />
  )
}

/** Segunda pantalla del inicio de sesión: pide el código de la aplicación de autenticación. */
export function CodigoDosPasos() {
  const { sesion, salir } = useAuth()
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      const { data, error: e1 } = await supabase.auth.mfa.listFactors()
      if (e1) throw e1
      const factor = data.totp.find((f) => f.status === 'verified')
      if (!factor) throw new Error('Esta cuenta no tiene un código configurado.')
      const { error: e2 } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: codigo })
      if (e2) throw e2
      // Al verificar, la sesión sube de nivel y la aplicación entra sola.
    } catch (err) {
      setError(mensaje(err))
      setCodigo('')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="pt-safe pb-safe grid min-h-dvh place-items-center px-6 py-12">
      <form onSubmit={enviar} className="grid w-full max-w-sm gap-5">
        <div className="grid size-12 place-items-center rounded-xl bg-primary text-primary-foreground"><ShieldCheck className="size-6" /></div>
        <div className="grid gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Código de verificación</h1>
          <p className="text-sm text-muted-foreground">
            Abre tu aplicación de autenticación y escribe el código de 6 dígitos de ZAPATONGT
            {sesion?.user.email ? <> para <strong className="text-foreground">{sesion.user.email}</strong></> : null}.
          </p>
        </div>
        <CampoCodigo value={codigo} onChange={setCodigo} autoFocus />
        {error && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
        <Button type="submit" size="lg" loading={enviando} disabled={codigo.length !== 6}>Verificar</Button>
        <Button variant="ghost" onClick={() => salir()}>Cerrar sesión</Button>
      </form>
    </div>
  )
}

type Alta = { id: string; qr: string; secreto: string }

/** Activar o quitar la verificación en dos pasos de la cuenta. */
export function AjusteDosPasos({ open, onClose }: { open: boolean; onClose: () => void }) {
  const confirmar = useConfirm()
  const [factorId, setFactorId] = useState<string | null | undefined>(undefined) // undefined = cargando
  const [alta, setAlta] = useState<Alta | null>(null)
  const [codigo, setCodigo] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function cargar() {
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error) { toast.error(mensaje(error)); setFactorId(null); return }
    setFactorId(data.totp.find((f) => f.status === 'verified')?.id ?? null)
    // El QR ya mostrado se conserva al cerrar y abrir: si se generara otro, el teléfono quedaría con la clave vieja.
    setAlta((a) => (a && data.all.some((f) => f.id === a.id && f.status !== 'verified') ? a : null))
  }
  useEffect(() => {
    if (!open) return
    setCodigo('')
    setFactorId(undefined)
    cargar()
  }, [open])

  async function empezar() {
    setOcupado(true)
    try {
      // Limpia intentos anteriores que quedaron a medias.
      const { data } = await supabase.auth.mfa.listFactors()
      for (const f of data?.all ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
      const { data: nuevo, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `ZAPATONGT ${Date.now()}`, issuer: 'ZAPATONGT' })
      if (error) throw error
      setAlta({ id: nuevo.id, qr: nuevo.totp.qr_code, secreto: nuevo.totp.secret })
    } catch (e) { toast.error(mensaje(e)) } finally { setOcupado(false) }
  }

  async function activar(e: FormEvent) {
    e.preventDefault()
    if (!alta) return
    setOcupado(true)
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: alta.id, code: codigo })
      if (error) throw error
      toast.success('Verificación en dos pasos activada')
      setAlta(null)
      setFactorId(alta.id)
    } catch (err) {
      const m = (err as { message?: string } | null)?.message ?? ''
      if (/factor not found/i.test(m)) setAlta(null)
      toast.error(/invalid totp/i.test(m)
        ? 'Código incorrecto. Si ya habías escaneado antes, borra en tu teléfono el código anterior de ZAPATONGT y escanea el QR que ves ahora.'
        : mensaje(err), { duration: 9000 })
      setCodigo('')
    } finally { setOcupado(false) }
  }

  async function otroQr() {
    const ok = await confirmar({
      titulo: '¿Generar un código QR nuevo?', confirmar: 'Generar',
      mensaje: 'El QR actual dejará de servir. Antes de escanear el nuevo, borra en tu teléfono el código de ZAPATONGT que ya habías guardado.',
    })
    if (ok) { setCodigo(''); await empezar() }
  }

  async function quitar() {
    if (!factorId) return
    const ok = await confirmar({
      titulo: '¿Quitar la verificación en dos pasos?', peligro: true, confirmar: 'Quitar',
      mensaje: 'Tu cuenta volverá a entrar solo con la contraseña. No es recomendable.',
    })
    if (!ok) return
    setOcupado(true)
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId })
      if (error) throw error
      await supabase.auth.refreshSession()
      toast.success('Verificación en dos pasos desactivada')
      setFactorId(null)
    } catch (e) { toast.error(mensaje(e)) } finally { setOcupado(false) }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !ocupado && onClose()} title="Verificación en dos pasos"
      description="Además de la contraseña, pide un código que cambia cada 30 segundos en tu teléfono.">
      {factorId === undefined ? <div className="grid place-items-center py-8"><Spinner /></div>
        : factorId ? (
          <div className="grid gap-4">
            <Badge tone="success" className="w-fit"><ShieldCheck /> Activada en esta cuenta</Badge>
            <p className="text-sm text-muted-foreground">
              Cada vez que inicies sesión se pedirá el código de tu aplicación de autenticación. Sin ese código, la contraseña sola no abre nada.
              Si cambias de teléfono, primero quítala aquí y vuelve a activarla en el nuevo.
            </p>
            <Button variant="danger-ghost" onClick={quitar} loading={ocupado} className="w-fit"><ShieldOff /> Quitar verificación</Button>
          </div>
        ) : alta ? (
          <form onSubmit={activar} className="grid gap-4">
            <ol className="grid list-decimal gap-1 pl-5 text-sm text-muted-foreground">
              <li>Abre Google Authenticator, Microsoft Authenticator o la app Contraseñas del iPhone.</li>
              <li>Escanea este código una sola vez (o escribe la clave a mano). Si ya tenías guardado un código de ZAPATONGT de un intento anterior, bórralo primero.</li>
              <li>Escribe aquí el código de 6 dígitos que te muestra.</li>
            </ol>
            <img src={alta.qr} alt="Código QR para la aplicación de autenticación" className="mx-auto size-48 rounded-xl bg-white p-2" />
            <p className="text-center text-xs break-all text-muted-foreground">Clave: <span className="font-mono text-foreground select-all">{alta.secreto}</span></p>
            <CampoCodigo value={codigo} onChange={setCodigo} autoFocus />
            <Button type="submit" loading={ocupado} disabled={codigo.length !== 6}>Activar</Button>
            <Button variant="ghost" onClick={otroQr} disabled={ocupado}>Generar otro código QR</Button>
          </form>
        ) : (
          <div className="grid gap-4">
            <Badge tone="warning" className="w-fit"><ShieldOff /> No activada</Badge>
            <p className="text-sm text-muted-foreground">
              Hoy tu cuenta se abre solo con la contraseña. Al activarla, aunque alguien consiga tu contraseña no podrá entrar sin tu teléfono.
              Cada cuenta la activa por separado.
            </p>
            <Button variant="accent" onClick={empezar} loading={ocupado} className="w-fit"><ShieldCheck /> Activar ahora</Button>
          </div>
        )}
    </Dialog>
  )
}
