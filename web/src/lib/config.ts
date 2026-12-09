// Valores públicos por diseño (la seguridad la dan las reglas RLS de la base).
// Se pueden reemplazar con variables de entorno en Netlify.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://pmdnbjorfimihsyxmfzh.supabase.co'
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_iEmlKYIF5_gEpacomrr-hA_Loc-g6Uy'

export const BUCKET_FOTOS = 'zapatongt-imagenes'

/** Dirección que se le manda a la clienta. El token es el secreto del enlace. */
// En producción siempre sale con el dominio de la tienda, aunque la aplicación
// se abra desde app.zapatongt.com o desde la dirección de Netlify.
const esProduccion = /(^|\.)zapatongt\.(com|netlify\.app)$/.test(location.hostname)
export const enlaceCatalogo = (token: string) => `${esProduccion ? 'https://zapatongt.com' : location.origin}/c/${token}`
