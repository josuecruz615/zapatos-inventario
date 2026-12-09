// Se carga antes que la aplicación (archivo aparte para que la política de seguridad
// del sitio pueda prohibir cualquier script escrito dentro de la página).
(function () {
  // En el dominio que ven las clientas no se muestra la aplicación: va a la página pública.
  // La aplicación se abre desde app.zapatongt.com. Esto solo la quita de la vista;
  // la seguridad real la dan el inicio de sesión y las reglas de la base de datos.
  if (/^(www\.)?zapatongt\.com$/.test(location.hostname)) {
    location.replace('/inicio.html')
    return
  }
  // Aplica el tema antes de pintar para evitar parpadeo.
  try {
    var t = localStorage.getItem('tema')
    if (t === 'oscuro' || (!t && matchMedia('(prefers-color-scheme: dark)').matches)) {
      document.documentElement.classList.add('dark')
    }
  } catch (e) {}
})()
