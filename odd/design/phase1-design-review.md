# Revisión del diseño · Fase 1

Fuente: export de Claude Design `Latin Pro — Sistema de Diseño.html` (187 artboards, leídos con Playwright:
`innerText` + controles de formulario de cada iframe). Se analizaron los artboards **móvil (390)**; tablet (768) y
escritorio (1440) solo se compararon para detectar contenido extra.
Reglas de negocio: ADR-0001…0035 y el brief `es/project/design-brief.md`. **Los ADR mandan sobre el diseño.**

## 1. Inventario

| Grupo | Vistas | Tamaños |
| --- | --- | --- |
| Sistema / estructura | Cerrar sesión (modal), Estructura admin, Estructura deportista, Estructura entrenador, Estructura "Más" (admin), Menú de usuario, 404, Error, Sesión expirada, Sin conexión | Móvil: las 10. Tablet y escritorio: 7 (sin estructura deportista, entrenador ni "Más"; en tablet/escritorio el menú lateral admin lista Entrenadores, Paquetes, Personalizados, Documentos, Asistencia, Configuración y "Rol: admin") |
| Primer ingreso | Términos menor, Términos adulto, Términos nueva versión, Términos texto completo, Datos identidad, Datos contacto, Datos resumen, Elegir disciplina, Disciplina precargada, Elegir plan, Instalar iPhone, Instalar Android, Notificaciones activadas, Notificaciones denegadas (14) | Móvil, tablet, escritorio (contenido idéntico) |
| Deportista | Inicio, Mis clases, Clase detalle, Pagos, Pagos Bre-B, Subir comprobante, Historial de pagos, Pago rechazado, Mi plan, Mi cuenta, Documentos (11) | Móvil, tablet, escritorio (idéntico) |
| Entrenador | Inicio, Asistencia, Deportistas, Perfil de deportista, Agenda, Mi cuenta (6) | Móvil, tablet, escritorio (agenda en tablet/escritorio es vista semanal sin "15:00 · Libre") |
| Admin | Inicio, Deportistas, Crear deportista, Credencial, Perfil de deportista, Cambiar nivel, Retiro, Entrenadores, Paquetes, Horarios, Personalizados, Pagos, Revisar comprobante, Documentos, Asistencia, Configuración (16) | Móvil, tablet, escritorio (solo cambia la navegación) |
| Componentes | Estados, Formularios, Modales, Notificaciones (toasts/tooltip), Fecha y hora, Calendario, Tablas, Resumen de precio, Badges de pago, Avatar y credencial, Sincronización y banners (11) | Móvil y escritorio (no hay tablet). Escritorio agrega "Modal de confirmación", calendario semanal y tabla con columnas Deportista/Nivel/Pago/Estado |

No hay artboards de **Login** ni de **Landing** en este export.

## 2. Cobertura frente al brief

| Brief | Estado | Qué falta |
| --- | --- | --- |
| 1.1 App con sesión (barra inferior / lateral) | Cubierto | — |
| 1.2 Barra inferior por rol | Parcial | Deportista dice "Torneos · Pronto" (no "Próximamente") |
| 1.3 "Más" admin | Cubierto | Agrega "Documentos", "Mi cuenta" y "Cerrar sesión" |
| 1.4 Menú de usuario + modal cerrar sesión | Parcial | Muestra "admin@latinpro" en vez de nombre de usuario; texto del modal habla de "correo" |
| 1.5 Páginas de sistema (404, 500, offline, expirada) | Cubierto | — |
| Estados obligatorios (cargando, vacío, error, offline, éxito, sin permiso) | Parcial | Solo como catálogo en "Componentes · estados"; ninguna pantalla real muestra skeleton, vacío ni error. Botones "Guardando…" no aparecen. "Sin permiso" no tiene botón a Inicio |
| Patrones de formulario | Parcial | Error bajo el campo sí; **no hay resumen de errores** arriba; hay botones deshabilitados por validación ("Aceptar y continuar", "Continuar", "Solicitar cambio de plan", "Retirar deportista") contra la regla del brief; sin alerta de error de servidor |
| Patrones de modales y avisos | Parcial | Hoja inferior "Descartar cambios" y modal de confirmación (escritorio). Falta modal destructivo genérico, sheet lateral, toasts de información/advertencia y con "Deshacer", alertas en línea de los 4 tipos |
| 2. Login (estados) | Falta | Ningún artboard de login |
| 3.1 Términos (menor/adulto/nueva versión) | Parcial | Variante menor **sin datos del acudiente** (nombre, documento, parentesco); un solo "Leer el texto completo" (no por casilla); sin errores; sin "Cerrar sesión" |
| 3.2 Datos personales por pasos | Parcial | Solo Identidad, Contacto y Resumen. **Faltan pantallas Acudiente, Emergencia y Salud**; falta foto de perfil, ciudad, segundo acudiente; sin errores (fecha inválida/futura, celular, foto); sin aviso de mayoría de edad. Numeración inconsistente ("Paso 5 de 5 · Resumen" y "Paso 5 de 5 · Instalar") |
| 3.3 Elegir plan | Parcial | Sin interruptor "Agregar clases personalizadas", sin precio unitario ni "Ahorra $X", sin resumen paquete + personalizados, sin "Pagas del 1 al 5"; sin casos (sin paquetes, no eligió, error) |
| 3.4 Instalar y notificaciones | Parcial | Falta "navegador no compatible", capturas ilustrativas y recordatorio en Inicio tras "Ahora no" (existe banner en Componentes) |
| 4.1 Inicio deportista | Parcial | Solo estado "Por confirmar"; faltan tarjetas Pendiente (días hasta el 5), Vencido, Confirmado, Rechazado; clases compradas/tomadas/restantes; personalizados sin agendar; vacíos; aviso de notificaciones desactivadas |
| 4.2 Mis clases | Parcial | Sin filtros grupales/personalizadas; detalle sin estado de asistencia; sin vacío; vista semana no dibujada en móvil |
| 4.3 Pagos | Parcial | Sin desglose; una sola llave sin etiqueta; sin fecha límite; subir comprobante sin cámara, vista previa, progreso, éxito, errores ni modal "¿Reemplazar comprobante?"; historial sin vacío; detalle sin "Comprobante eliminado por antigüedad" |
| 4.4 Mi plan | Parcial | Sin selector de cambio, sin "Aplica desde el 1 de {mes}", sin cambio programado ni "Cancelar cambio", sin toast |
| 4.5 Mi cuenta | Parcial | **Solo lectura**: sin "Editar", sin foto, sin usuario/contraseña de solo lectura, sin salud/emergencia, sin casos |
| 4.6 Documentos | Parcial | Lista de estados, no de archivos (nombre, tipo, fecha, tamaño, "Ver"); sin flujo de subida, errores, reemplazo ni vacío |
| 5.1 Inicio entrenador | Parcial | Sin personalizados asignados; sin vacío |
| 5.2 Tomar asistencia | Parcial | Sin "Marcar todas presentes", contador "12 de 15", fotos; conflicto no dice quién cambió; sin toast/error/"¿Salir sin guardar?"; sin vacío |
| 5.3 Mis deportistas | Parcial | Falta "Información restringida" |
| 5.4 Agenda | Parcial | Sin personalizados, sin detalle en sheet |
| 5.5 Mi cuenta entrenador | Parcial | Igual que 4.5 (solo lectura) |
| 6.1 Inicio admin | Parcial | Faltan alertas de fecha de nacimiento vs marca de menor, deportistas sin plan, términos pendientes; "clases de hoy" |
| 6.2 Deportistas (lista, crear, credencial, ficha, nivel, baja) | Parcial | Lista sin filtro por modalidad ni orden, sin vacío/"sin resultados" (paginación solo en Componentes). Crear sin "Es adulta" ni modalidad/nivel, sin errores (documento repetido). Ficha sin pestañas Plan y nivel, Personalizados, Términos aceptados, **Documentos**; sin "Editar datos". Baja sin aviso de borrado de documentos |
| 6.3 Entrenadores | Parcial | Solo lista; faltan alta, credencial, ficha y baja |
| 6.4 Paquetes | Parcial | Solo lista; sin modalidad/nivel, sin formulario, sin personalizados (precio unitario $45.000 y paquetes por cantidad), sin casos |
| 6.5 Grupos y horarios | Parcial | Vista por día + choque; falta formulario, vista semanal admin, grupo sin entrenador, borrar grupo |
| 6.6 Personalizados (agendar) | Falta | La pantalla muestra "planes" de N clases, no agenda (deportista con créditos, entrenador, fecha, hora, reprogramar, cancelar) |
| 6.7 Pagos | Parcial | Sin zoom/PDF, sin fecha de envío, sin modal de confirmación, sin opciones rápidas de rechazo, sin filtro por mes ni vencidos, sin vacío |
| 6.8 Documentos globales | Parcial | Solo lista con filtros de estado; **sin subir, eliminar uno, eliminar todos (por deportista o globales) con "ELIMINAR"**, progreso ni resultado |
| 6.9 Asistencia | Parcial | Consulta por día; sin corrección ni registro de quién cambió |
| 6.10 Configuración | Parcial | Sin frecuencia de recordatorio en días + hora, sin retención en meses, una sola llave sin agregar/eliminar, sin "publicar nueva versión" |
| 6.11 Mi cuenta admin | Falta | El menú enlaza "Mi cuenta" pero no hay artboard de admin |
| 7. Componentes nuevos | Parcial | Presentes: hoja inferior, modal de confirmación (escritorio), fecha/hora, calendario, tabla con paginación, selector +/−, resumen de precio, badges, línea de tiempo (en pago rechazado), avatar con iniciales, credencial con copiar, sincronización, banners, tooltip, buscador. Faltan: diálogo destructivo con confirmación escrita (genérico), sheet lateral, stepper visual, subida con cámara/vista previa/progreso/error, visor de imagen con zoom y PDF, avatar con foto, resumen de errores de formulario, toast con acción |

## 3. Conflictos con los ADR

| Pantalla | Texto exacto del diseño | ADR | Conflicto |
| --- | --- | --- | --- |
| Cerrar sesión | "Tendrás que volver a ingresar con tu correo para ver tu información." | 0006, 0015 | El ingreso es con **usuario**, nunca correo |
| Menú de usuario | "admin@latinpro" | 0015 | El correo interno nunca se muestra; mostrar usuario y rol |
| Barra deportista | "Torneos · Pronto" | 0031, 0023 | Debe decir "Próximamente" y estar deshabilitado |
| Notificaciones activadas | "Te avisaremos de tus clases, pagos y torneos." | 0023 | Torneos es fase 2 |
| Datos contacto (onboarding) | "Correo electrónico · Opcional" (`input:email`) | 0022, 0031 | Ningún formulario pide email |
| Mi cuenta deportista / entrenador | "Correo electrónico · nombre@correo.com" / "laura@correo.com" | 0022, 0031, 0035 | Idem; además falta usuario/contraseña en solo lectura |
| Crear deportista | "Correo del acudiente · Opcional" | 0006, 0031 | El alta solo pide nombres y documento; sin email |
| Crear deportista | "Segundo apellido · Obligatorio" | 0006 | Segundo apellido es opcional (el texto "Solo son obligatorios el nombre, los apellidos y el documento" también) |
| Crear deportista | "Fecha de nacimiento · Opcional" | 0021 (L24) | La fecha se pide en el onboarding, no en el alta; falta marca "Es adulta" (menor por defecto) |
| Crear deportista | "Disciplina · Opcional · Gimnasia artística" | 0009, 0013 | Faltan modalidad(es) y nivel, que el admin asigna |
| Crear deportista | "Si el usuario ya existe, se agrega la segunda letra del segundo apellido." | 0006 | Regla incompleta: se agregan más letras hasta agotar el apellido y luego sufijo numérico desde 2 |
| Credencial | "La contraseña no se muestra completa." + "Mostrar contraseña" | 0006, 0007 | La contraseña es el documento; brief pide "No se volverán a mostrar". Definir |
| Elegir disciplina | "ELIGE TU DISCIPLINA · Gimnasia artística o porras." / "Elige la disciplina a la que se inscribe la deportista." | 0009, 0013 (a), 0022, 0023 | La deportista no elige: el admin asigna modalidad y nivel; el onboarding es términos → datos → plan; Porras es fase 2 |
| Disciplina precargada | "El club asignó tu disciplina. Si necesitas cambiarla, escríbenos por WhatsApp." | 0022, 0023 | Paso no previsto; Porras aparece como opción |
| Términos menor | "Acepto los términos como acudiente responsable" | 0021 | Faltan nombre, documento y parentesco del acudiente y la declaración de **representante legal** |
| Términos nueva versión | "Acepto la versión 2 de los términos" (una casilla) | 0021 | Si cambia la política de datos también debe aceptarse; dos documentos versionados |
| Datos identidad | "Fecha de nacimiento · Cargado por el club" | 0021, 0022 | La deportista la ingresa (obligatoria); el club no la carga |
| Datos contacto | "Dirección · Opcional", "Barrio · Opcional"; sin ciudad | 0022 | Dirección, barrio y ciudad son obligatorios |
| Datos resumen | "Acudiente · Pendiente", "Emergencia · Pendiente", "Salud (opcional)" sin pantallas | 0022 | Faltan los pasos Acudiente, Emergencia y Salud (y foto de perfil) |
| Elegir plan | "Plan personalizado · Elige cuántas clases al mes" (como alternativa al paquete) | 0009, 0013 | Los personalizados son clases 1-a-1 **adicionales** al paquete (interruptor + cantidad) |
| Elegir plan / Paquetes admin | "Paquete de 4/8/12 clases … Gimnasia artística" | 0009, 0013 (a) | Paquetes por modalidad y nivel; la deportista solo ve los de su modalidad/nivel |
| Admin personalizados | "Planes con cantidad de clases a medida. Sofía Ramírez · 10 clases al mes" | 0009, 0010, 0013 (c) | Es agenda de clases 1-a-1 (entrenador, fecha, hora) con créditos; precio unitario $45.000 y paquetes por cantidad |
| Mi plan | "Puedes solicitar un cambio de plan." / "Solicitar cambio de plan" | 0013 | La deportista cambia directamente; aplica el mes siguiente (no es solicitud) |
| Pagos Bre-B | "Llave Bre-B · [llave pendiente de definir]"; "Titular · [nombre legal pendiente]" | 0034 | Llave `@3232940600`; varias llaves con etiqueta, cada una con copiar; mostrar fecha límite (día 5) |
| Configuración | "Llave Bre-B de la academia [llave pendiente de definir]" (una, solo copiar) | 0034 | Agregar/eliminar llaves; no eliminar la última |
| Resumen de precio | "Descuento por pago anticipado · Aplica al pagar antes del día 5" | 0012 | No hay descuentos ni recargos decididos |
| Configuración | "Recordatorio de pago, 3 días antes" | 0012, 0028 | Recordatorios desde el día 6, frecuencia en días y hora, hasta que haya comprobante |
| Configuración | "Años de conservación de datos · 5 años" | 0014 | Retención de comprobantes en meses (12 por defecto); documentos se borran al desactivar |
| Pagos / badges | "Pagado" | 0012 | El estado es Confirmado (el brief usa "Confirmado") |
| Pagos / badges | "Rechazado" como estado del mes | 0012 | Al rechazar el pago vuelve a Pendiente con motivo visible; "Rechazado" solo como evento/motivo |
| Retiro | "Su acceso se desactiva y sale de los grupos. Los pagos y el historial se conservan." / "Escribe RETIRAR para confirmar · Opcional" | 0014, 0033 | Debe advertir que los documentos se borran de inmediato; la confirmación escrita es obligatoria |
| Mi cuenta (todos los roles) | Solo lectura, sin "Editar" | 0035 | Cada rol ve y edita sus datos; usuario y contraseña de solo lectura |
| Documentos deportista | Sin subir genérico, sin ver archivo | 0033 | La deportista sube sus documentos en su perfil |
| Documentos admin | Solo filtros "Todos / Por vencer / Pendientes" | 0033 | Subir, eliminar uno, todos de una deportista, todos de todas (confirmación escrita) |
| Asistencia admin | Solo consulta | 0013, 0027 | El admin también marca y corrige; cambios auditados |
| Asistencia entrenador | "Este registro cambió en otro dispositivo. · Ver cambios" | 0027 | LWW: mostrar valor final y quién lo cambió (brief) |
| Entrenador inicio / perfil | "2 deportistas tienen un documento por vencer esta semana." / pestaña "Pagos" | 0033, 0012 | RLS: documentos solo deportista y admin; pagos del deportista no están previstos para el entrenador |

## 4. Novedades del diseño sin ADR (preguntas para el dueño)

| Texto exacto | Pregunta |
| --- | --- |
| "ELIGE TU DISCIPLINA" / "TU DISCIPLINA … El club asignó tu disciplina" | ¿Se elimina este paso (el admin asigna) o se quiere un paso de "revisar disciplina/modalidad/nivel" de solo lectura? |
| "Porras · Programa de porras" en onboarding, entrenador y horarios | ¿Porras visible en fase 1 o se oculta hasta fase 2? |
| "Cargado por el club" en campos del onboarding y Mi cuenta | ¿El admin puede cargar datos (acudiente, fecha) antes del primer ingreso? Hoy el alta solo tiene nombres y documento |
| "El club ya registró algunos datos … avísanos si algo está mal." | ¿Cómo se "avisa"? ¿Flujo de reporte de error de datos? |
| "Titular · [nombre legal pendiente]" | ¿Mostrar titular de la llave Bre-B? ¿Campo en la llave? |
| "Fecha del pago · Opcional", "Referencia de la transferencia · Opcional", "Monto reportado" | ¿Se agregan estos datos al comprobante (ADR-0012)? |
| "JPG, PNG o PDF · máximo 5 MB" | ¿Se fija 5 MB como límite (ADR-0014 no define número)? |
| "Descuento por pago anticipado" | ¿Existe descuento? Hoy contradice ADR-0012 |
| "Recordatorio de clase, 1 hora antes" | ¿Anticipación configurable para recordatorios de clase? |
| "Años de conservación de datos · 5 años" | ¿Retención general de datos personales (aparte de la de archivos)? |
| "Certificado médico · Vence el 20 de enero · Por vencer" | ¿Los documentos tienen vencimiento y aviso? ¿Cuáles son los tipos (pendiente en ADR-0033)? |
| "Autorización de uso de imagen · Falta por firmar" | ¿Nueva autorización (uso de imagen) dentro del consentimiento de ADR-0021? ¿Firma en la app? |
| "Términos y condiciones · Versión 1 · aceptada" dentro de Documentos | ¿Las aceptaciones se listan como documentos? |
| "Sala principal", "Sala 2", "Choque en Sala 2" | ¿Se crea la entidad **Sala/lugar** para grupos y choques de horario? |
| "Llega 10 minutos antes para el registro de asistencia." | ¿Texto fijo o configurable? |
| "Aplica desde" (cambiar nivel) | ¿El cambio de nivel tiene fecha de efecto? ¿Cambia los paquetes visibles? |
| "Retiradas" vs "Inactivas"; "Motivo · Selecciona un motivo" | ¿Dos estados distintos? ¿Lista de motivos de retiro? ¿Reactivación? |
| "Solicitar cambio de plan" | ¿Cambio directo (ADR-0013) o solicitud que aprueba el admin? |
| "Contactar a la academia" (pago rechazado) | ¿Enlace a WhatsApp? |
| "Asistencia de este mes · 86%", "Asistencia de hoy · 82 %" | Métrica no definida; ¿base de cálculo? |
| Pestaña "Pagos" en el perfil visto por el entrenador | ¿El entrenador ve pagos? |
| "Documentos" dentro de "Más" (admin) | Aceptado por ADR-0033; actualizar el brief |
| "Política de datos · versión 1 · Archivada" sin versión activa | ¿Ejemplo erróneo? Siempre debe haber una versión vigente |

## 5. Vistas necesarias que no están en el diseño ni en el brief

| Vista | Motivo (ADR) |
| --- | --- |
| Centro de notificaciones in-app | 0010: fallback para quien no instala o niega permisos |
| Registro de auditoría (logins, pagos, asistencia, documentos, ediciones) | 0007, 0012, 0027, 0033, 0035 |
| Gestión de cuentas admin (crear/desactivar otro admin) | 0006, 0015: cuentas creadas solo por admin; no hay flujo para admins |
| Historial de recordatorios enviados y ejecuciones de jobs | 0012, 0028 |
| Desbloqueo de cuenta bloqueada por intentos | 0007 |
| Reactivar deportista retirada (re-subir documentos) | 0014 |
| Revisión de discrepancia menor/adulto (alerta → acción) | 0021, 0022 |
| Aceptaciones de términos por deportista (versión, fecha, acudiente, IP) | 0021 |
| Admin: detalle/historial de un pago (quién cambió y cuándo) | 0012 |
| Deportista: créditos de personalizados y su agenda | 0013 (c) |
| Admin: alta/edición de paquetes, grupos y personalizados (formularios) | 0009, 0010 |
| Entrenador: alta, credencial y ficha | 0006 |
| Login completo con estados | 0005, 0007, 0015 |
| Navegador no compatible con push/instalación | 0010 |
| Admin: deportistas sin plan / sin pago del mes (cierre de mes, clases perdidas) | 0009, 0013 |

## 6. Tokens, colores y componentes frente a ADR-0031

El export no define variables CSS (estilos en línea). Fuentes: Inter y Archivo Black (coinciden). Colores medidos en
los artboards móviles, con contraste calculado:

| Color | Uso observado | En ADR-0031 | Contraste (fondo / card / muted) |
| --- | --- | --- | --- |
| `#05070D`, `#F4F8FF`, `#0066FF`, `#00E5FF`, `#D9A441`, `#C42B3B`, `#9FB0CC` | Base | Sí | — |
| `#B9C6DD` | Texto secundario (subtítulos, barra inferior inactiva) | **No** | 11.69 / 11.08 / 8.25 |
| `#D6E0F2`, `#E3EAF7` | Badge "Pendiente", textos | **No** | ≥ 14 / 14 / 10 |
| `#7FF3FF` | Badge "Pagado" (fondo `rgba(0,229,255,.12)`) | **No** (propuesta "success") | 15.51 / 14.70 / 10.95 |
| `#F0CF8A` | Badge "Por confirmar" (fondo `rgba(217,164,65,.14)`) | **No** (propuesta "warning") | 13.42 / 12.72 / 9.48 |
| `#FF8A95` | Badges "Rechazado" y "Vencido" | **No** (ADR usa `#FF6B7A` para error) | 8.94 / 8.47 / 6.31 |
| `#6B7C9C` | Botones deshabilitados y placeholders | **No** | 4.78 / 4.53 / **3.38** (bajo en muted) |
| `rgba(10,15,30,.94)`, `rgba(5,7,13,.5/.6)`, blancos translúcidos `.03–.30` | Barras, overlays, bordes | No como token | — |

- Radios usados: 8, 14, 16, 20, 24, 28, 32 px y 999 px (pill); el ADR fija `--radius: 1rem` con escalas derivadas.
- "Rechazado" y "Vencido" comparten color (se distinguen por texto, como pide el diseño).
- Componentes nuevos sin token: badges de pago (success/warning), banner offline, indicador de sincronización.
- Propuesta: agregar tokens `success` `#7FF3FF`, `warning` `#F0CF8A`, `text-secondary` `#B9C6DD` y decidir si el rojo de
  badges usa `#FF8A95` o `destructive-text` `#FF6B7A` (actualizar ADR-0031). El texto deshabilitado `#6B7C9C` no
  necesita 4.5:1 (WCAG exime controles deshabilitados), pero los placeholders sí deberían usar `muted-foreground`.

## Revisión 2 — exports del 2026-12-28

Fuentes: `Latin Pro — Sistema de Diseño.html` (382 artboards) y `Latin Pro — Estados de carga y error.html` (120
artboards), leídos con Playwright (`innerText` + controles de cada iframe). Análisis sobre móvil (390); tablet y
escritorio solo para detectar contenido extra. Reglas: ADR-0001…0036 (ADR-0036 ya responde varias preguntas de la
revisión 1) y el brief. **Los ADR mandan sobre el diseño.**

### R2.1 Inventario (delta)

**Sistema de Diseño:** 187 → 382 artboards (+195, 65 vistas nuevas × 3 tamaños). **No se eliminó ninguno**; los 187
anteriores siguen con el mismo contenido salvo la numeración del onboarding ("Paso 1 de 6 · Identidad" … "Paso 6 de 6 ·
Resumen").

| Grupo | Vistas nuevas (móvil, tablet y escritorio) | # |
| --- | --- | --- |
| Sistema | sin permiso | 1 |
| Primer ingreso | acudiente, emergencia, salud | 3 |
| Deportista | notificaciones, documentos vacio, documentos subir, documentos error, documento reemplazar, documento eliminar, pagos detalle, pagos vacio, pago reemplazar, mi plan cambio programado, creditos personalizados, inicio vacio, mis clases vacio, cargando, error carga | 15 |
| Entrenador | notificaciones, asistencia sincronizando, asistencia conflicto, asistencia vacio, asistencia error guardar, asistencia salir sin guardar, inicio vacio, deportista salud restringida | 8 |
| Admin | mi cuenta, cuentas admin, cuenta admin alta, cuenta admin baja, auditoria, auditoria sin resultados, recordatorios, recordatorios error, desbloquear cuenta, deportista reactivar, entrenador alta, entrenador dar de baja, entrenadores vacio, notificaciones, personalizados agendar, personalizados agendar sin creditos, personalizados cancelar, deportista ficha pagos, deportista ficha terminos, deportista ficha asistencia, deportista ficha personalizados, deportistas sin resultados, documentos eliminar todos, documentos eliminar resultado, documentos sin resultados, pagos rechazar, pagos confirmar, pagos vacio, paquete editar, paquetes vacio, paquetes error, paquete en uso, grupo nuevo, grupo borrar, horarios vacio, asistencia corregir, configuracion llave eliminar, configuracion publicar terminos | 38 |
| Componentes | — (sin cambios) | 0 |

- Tablet/escritorio: mismo texto que móvil; solo agregan la barra lateral admin (Entrenadores, Paquetes,
  Personalizados, Documentos, Asistencia, Configuración). **Ni la barra lateral ni "Más" enlazan** Cuentas de admin,
  Auditoría, Recordatorios, Cuentas bloqueadas ni Notificaciones; ningún encabezado tiene botón de notificaciones (solo
  "Mi cuenta").

**Estados de carga y error (archivo nuevo):** 120 artboards = 20 vistas × {cargando, error carga} × 3 tamaños.

| Rol | Vistas con "cargando" y "error carga" |
| --- | --- |
| Admin (10) | inicio, deportistas, pagos, horarios, personalizados, documentos, asistencia, configuracion, entrenadores, mi cuenta |
| Entrenador (5) | inicio, asistencia, deportistas ("MIS DEPORTISTAS"), agenda, mi cuenta |
| Deportista (5) | inicio, mis clases, mi plan, documentos, mi cuenta |

No hay artboards de **Login** ni de **Landing** en ninguno de los dos archivos.

### R2.2 Estado de los hallazgos de la revisión 1

#### Sección 2 (cobertura del brief)

| Brief | Estado | Evidencia R2 |
| --- | --- | --- |
| 1.1 App con sesión | Resuelto | Sin cambios (ya cubierto) |
| 1.2 Barra por rol | Sigue | "Torneos / Pronto" en todas las vistas de deportista |
| 1.3 "Más" admin | Sigue (amplía) | Sigue "Entrenadores / Paquetes / Personalizados / Documentos / Asistencia / Configuración / Mi cuenta / Cerrar sesión"; no enlaza las vistas nuevas |
| 1.4 Menú + cerrar sesión | Sigue | "admin@latinpro"; "Tendrás que volver a ingresar con tu correo…" |
| 1.5 Páginas de sistema | Resuelto | + "NO TIENES ACCESO A ESTA SECCIÓN … Ir a Inicio" |
| Estados obligatorios | Parcial | Vacíos y errores reales en muchas vistas (ver R2.5); skeleton con `aria-busy="true" aria-label="Cargando"`; "Guardando…" (deportista cargando) y "Subiendo…". Faltan toasts de éxito por pantalla y offline por pantalla |
| Patrones de formulario | Parcial | Siguen botones deshabilitados por validación: "Rechazar pago", "Guardar" (paquete), "Guardar grupo", "Agendar clase" (sin créditos), "Eliminar todos los documentos", "Retirar deportista", "Aceptar y continuar". Sin resumen de errores ni alerta de error de servidor |
| Modales y avisos | Parcial | Nuevos modales de confirmación (confirmar pago, desbloquear, reactivar, cancelar cambio, publicar términos, eliminar llaves) y destructivos (borrar grupo, eliminar documento, eliminar todos). Siguen faltando sheet lateral, toasts info/advertencia y "Deshacer" |
| 2. Login | Sigue (falta) | Ningún artboard |
| 3.1 Términos | Sigue | Variantes sin cambios: "Acepto los términos como acudiente responsable"; un solo "Leer el texto completo" |
| 3.2 Datos por pasos | Parcial | Nuevos pasos "Paso 3 de 6 · Acudiente", "Paso 4 de 6 · Emergencia", "Paso 5 de 6 · Salud". Faltan foto, ciudad, errores y aviso de mayoría de edad; instalar sigue "Paso 5 de 5 · Instalar" |
| 3.3 Elegir plan | Sigue | "Plan personalizado · Elige cuántas clases al mes"; sin "Ahorra $X" ni "Pagas del 1 al 5" |
| 3.4 Instalar y notificaciones | Sigue | Sin "navegador no compatible"; recordatorio en Inicio ahora sí: "Las notificaciones están desactivadas. Actívalas…" (Parcial) |
| 4.1 Inicio deportista | Parcial | + vacío "AÚN NO TIENES UN PLAN" y aviso de notificaciones. Siguen faltando tarjetas Pendiente/Vencido/Confirmado/Rechazado y compradas/tomadas/restantes |
| 4.2 Mis clases | Parcial | Vacío con filtros "Todas / Grupales / Personalizadas"; detalle sigue sin estado de asistencia |
| 4.3 Pagos | Parcial | + "pagos detalle" (línea de tiempo "Vence el 5 de enero"), "¿Reemplazar comprobante?", vacío, error. Sigue una sola llave, sin desglose; subir comprobante sin progreso ni éxito |
| 4.4 Mi plan | Parcial | + "Cambio programado / Aplica desde el 1 de febrero / Cancelar cambio". Pantalla principal sigue "Solicitar cambio de plan" (deshabilitado) |
| 4.5 Mi cuenta | Sigue | Deportista sin "Editar", con "Correo electrónico" |
| 4.6 Documentos | Parcial | + vacío "AÚN NO SUBISTE DOCUMENTOS", subir con progreso "Subiendo… 60 %", error "Reintentar", reemplazar, eliminar. Lista sigue siendo de estados (sin tamaño ni "Ver") |
| 5.1 Inicio entrenador | Parcial | + vacío "NO TIENES CLASES HOY"; sin personalizados asignados en Inicio (sí en notificaciones) |
| 5.2 Tomar asistencia | Parcial | + sincronizando, conflicto, error al guardar, "¿Salir sin guardar?", vacío. Faltan "Marcar todas presentes", contador "12 de 15", fotos, toast |
| 5.3 Mis deportistas | Resuelto | "INFORMACIÓN RESTRINGIDA" (ver R2.3 sobre "Solicitar acceso") |
| 5.4 Agenda | Sigue | Sin personalizados ni sheet |
| 5.5 Mi cuenta entrenador | Sigue | "Correo electrónico / laura@correo.com", sin "Editar" |
| 6.1 Inicio admin | Sigue | Sin alertas de menor/adulto, sin plan, términos pendientes |
| 6.2 Deportistas | Parcial | + "SIN RESULTADOS", fichas Pagos/Asistencia/Personalizados/Términos, error "Ya existe una deportista con este tipo y número de documento." Siguen sin "Es adulta", modalidad/nivel, pestaña Documentos, "Editar datos", "Pasar a Inactiva" |
| 6.3 Entrenadores | Parcial | + "NUEVO ENTRENADOR", "DAR DE BAJA", vacío. Sin credencial ni ficha |
| 6.4 Paquetes | Parcial | + "Editar paquete" (errores "El precio debe ser mayor a $0.", "Ya existe un paquete de 8 clases…"), vacío, error, "No se puede borrar este paquete". Sin precio unitario ni paquetes de personalizados |
| 6.5 Grupos y horarios | Parcial | + "Nuevo grupo", "¿Borrar el grupo…?", vacío. Sin vista semanal admin ni grupo sin entrenador |
| 6.6 Personalizados | Parcial | + "AGENDAR CLASE" (deportista con créditos, entrenador, fecha, hora), sin créditos, "¿Cancelar esta clase personalizada?". Lista sigue "PLANES PERSONALIZADOS"; sin reprogramar ni choque del entrenador |
| 6.7 Pagos | Parcial | + rechazo con opciones "Monto incorrecto / Ilegible / No llegó / Otro", confirmar con modal, vacío. Sin zoom/PDF, fecha de envío, filtro por mes ni vencidos |
| 6.8 Documentos globales | Parcial | + "¿Eliminar todos los documentos? … 128 documentos de 42 deportistas", resultado parcial "Se eliminaron 120 de 128", filtros deportista/tipo. Sin subir ni eliminar uno |
| 6.9 Asistencia | Resuelto | "Corregir asistencia · Mateo Gómez … Se registrará quién hizo el cambio y cuándo." |
| 6.10 Configuración | Parcial | + "¿Eliminar 2 llaves Bre-B? … Debe quedar al menos una llave activa.", "¿Publicar la versión 3…?". Pantalla sin cambios (ver sección 3) |
| 6.11 Mi cuenta admin | Parcial | Nueva: usuario/contraseña solo lectura y "Tu usuario y contraseña los gestiona la academia."; sin "Editar" explícito ni secciones |
| 7. Componentes | Sigue | Catálogo de componentes sin cambios |

#### Sección 3 (conflictos con ADR)

| Conflicto R1 | Estado | Evidencia R2 |
| --- | --- | --- |
| Cerrar sesión con "correo" | Sigue | "Tendrás que volver a ingresar con tu correo…" |
| "admin@latinpro" | Sigue | Menú móvil |
| "Torneos · Pronto" | Sigue | Barra deportista |
| Notificaciones "y torneos" | Sigue | "Te avisaremos de tus clases, pagos y torneos." |
| Email en onboarding contacto | Sigue | `input:email` "Correo electrónico · Opcional" |
| Email en Mi cuenta deportista/entrenador | Sigue | "nombre@correo.com" / "laura@correo.com" |
| "Correo del acudiente" al crear | Sigue | Crear deportista y Componentes · formularios |
| "Segundo apellido · Obligatorio" | Sigue (se extiende) | También en onboarding identidad, "NUEVA CUENTA DE ADMIN" y "NUEVO ENTRENADOR" |
| "Fecha de nacimiento · Opcional" al crear | Parcial | ADR-0036 permite datos extra del admin; debe ir en "Datos adicionales (opcional)". Sigue sin "Es adulta" |
| Disciplina sin modalidad/nivel | Sigue | "Disciplina · Opcional · Gimnasia artística" |
| Regla de colisión de usuario | Sigue | "…se agrega la segunda letra del segundo apellido." |
| Credencial "no se muestra completa" | Sigue | Sin cambios |
| "ELIGE TU DISCIPLINA" / "Disciplina precargada" | Sigue | Artboards siguen; ADR-0036 los elimina |
| Términos menor sin datos del acudiente | Parcial | Datos movidos al paso "Acudiente" (después de aceptar); el modal sigue sin documento del acudiente ni "representante legal" |
| Nueva versión con una casilla | Sigue | "Acepto la versión 2 de los términos" |
| "Fecha de nacimiento · Cargado por el club" | Parcial | ADR-0036 permite precarga; debe seguir siendo obligatoria y editable por la deportista |
| Dirección/barrio opcionales, sin ciudad | Sigue | "Dirección · Opcional", "Barrio · Opcional" |
| Faltan pasos Acudiente/Emergencia/Salud | Resuelto | Pasos 3–5 de 6 |
| Personalizado como alternativa al paquete | Sigue | "Plan personalizado · Elige cuántas clases al mes" |
| Paquetes sin modalidad/nivel | Parcial | "Editar paquete" tiene "Nivel", pero "Modalidad · Gimnasia artística" (es disciplina) |
| Admin personalizados como "planes" | Parcial | Existe "AGENDAR CLASE"; la lista sigue "10 clases al mes · $ — COP · Activo" |
| "Solicitar cambio de plan" | Sigue | Mi plan principal |
| Bre-B sin llave ni varias llaves | Sigue | "[llave pendiente de definir]", "Copiar titular" |
| Config: una llave | Parcial | Modal de eliminar varias; sin lista ni "Agregar" |
| "Descuento por pago anticipado" | Sigue | Componentes · resumen precio |
| "Recordatorio de pago, 3 días antes" | Sigue | Configuración |
| "5 años" de conservación | Sigue | Configuración |
| "Pagado" | Sigue | Pagos, historial, ficha pagos, pestaña admin "Pagados". El modal sí dice "verá el pago como Confirmado" |
| "Rechazado" como estado | Sigue | "Pago de marzo / Rechazado", filtro "Rechazados" |
| Retiro sin aviso de documentos y confirmación opcional | Sigue | "Escribe RETIRAR para confirmar · Opcional" |
| Mi cuenta solo lectura | Parcial | Admin con usuario/contraseña solo lectura; deportista y entrenador sin "Editar" |
| Documentos deportista sin subir/ver | Parcial | Subir, reemplazar, eliminar; sin "Ver" |
| Documentos admin solo filtros | Parcial | Eliminar todos de todas; faltan subir, eliminar uno y todos de una deportista |
| Asistencia admin solo consulta | Resuelto | "Corregir asistencia" |
| Conflicto LWW sin autor | Resuelto | "Mateo Gómez figura como "Ausente" por Diego Castro. Se muestra el valor final." |
| Entrenador: documentos y pestaña "Pagos" | Parcial | ADR-0036 permite documentos al entrenador; la pestaña "Pagos" sigue (ADR-0036: no pagos) |

#### Sección 4 (preguntas) — respuestas de ADR-0036 frente al diseño

| Pregunta R1 | Estado | Evidencia R2 |
| --- | --- | --- |
| Paso de disciplina | Respondido (eliminar); diseño Sigue | Artboards presentes |
| Porras en fase 1 | Respondido (fase 2); diseño Sigue | "Porras" en grupo nuevo, horarios, entrenador |
| "Cargado por el club" | Respondido (permitido) | Coherente con ADR-0036 |
| "avísanos si algo está mal" | Sigue abierta | Texto igual |
| Titular Bre-B | Sigue abierta | "Copiar titular" |
| Fecha/referencia/monto en comprobante | Respondido (no); diseño Sigue | "Fecha del pago · Opcional", "Referencia…", "Monto reportado" |
| Límite 5 MB | Sigue abierta | Y ahora "Máximo 10 MB" en documentos |
| Descuento | Respondido (no); diseño Sigue | Resumen de precio |
| Recordatorio de clase 1 hora | Respondido (1 h, configurable) | Config muestra texto fijo |
| Retención 5 años | Respondido (meses); diseño Sigue | "5 años" |
| Vencimiento de documentos | Respondido (no vencen); diseño Sigue y se extiende | Ver R2.3 |
| Autorización de uso de imagen | Sigue abierta | "Autorización de uso de imagen · Falta por firmar" |
| Aceptaciones como documentos | Parcial | Ficha "Términos" nueva, pero Documentos sigue listando "Términos y condiciones · Versión 1" |
| Salas | Respondido (no hay); diseño Sigue y se extiende | Ver R2.3 |
| "Llega 10 minutos antes" | Sigue abierta | Igual |
| "Aplica desde" en cambio de nivel | Sigue abierta | Igual |
| Retirada vs Inactiva | Respondido (dos estados con motivo, reactivar) | "REACTIVAR DEPORTISTA" (solo variante Inactiva); falta "Pasar a Inactiva" |
| Solicitar cambio de plan | Respondido (directo); diseño Sigue | Mi plan |
| "Contactar a la academia" | Sigue abierta | Igual |
| % de asistencia | Sigue abierta | "86 %", "82 %", "Asistencias del mes · 86 %" |
| Pagos para el entrenador | Respondido (no); diseño Sigue | Pestaña "Pagos" |
| Documentos en "Más" | Resuelto | — |
| Política sin versión activa | Sigue | "Política de datos · versión 1 / Archivada" |

#### Sección 5 (vistas que faltaban)

| Vista | Estado | Evidencia R2 |
| --- | --- | --- |
| Centro de notificaciones | Resuelto | Deportista, entrenador y admin: "Marcar todas como leídas"; sin punto de entrada |
| Auditoría | Parcial | "Quién cambió qué y cuándo." con usuario y entidad; sin filtro de fecha ni error |
| Cuentas admin | Parcial | Lista, alta y baja; sin tarjeta de credenciales |
| Historial de recordatorios / jobs | Parcial | "Entregado / Sin entregar" y error; sin ejecuciones de jobs ni vacío |
| Desbloqueo | Resuelto | "¿Desbloquear la cuenta de Andrés Peña?" |
| Reactivar | Parcial | Solo desde Inactiva: "Sus pagos y documentos siguen igual." |
| Revisión menor/adulto | Sigue | Sin vista ni alerta |
| Aceptaciones de términos | Resuelto | "Aceptados el 3 de enero · por el acudiente Carlos Ramírez" (sin documento, IP) |
| Detalle/historial de pago admin | Sigue | Solo lista en ficha |
| Créditos de personalizados | Resuelto | "Comprados 8 / Agendados 5 / Tomados 3 / Restantes 3" (ver R2.4) |
| Formularios paquetes/grupos/personalizados | Parcial | Paquete y grupo sí; precio de personalizados no |
| Entrenador alta/credencial/ficha | Parcial | Alta sí; credencial y ficha no |
| Login | Sigue | — |
| Navegador no compatible | Sigue | — |
| Deportistas sin plan / cierre de mes | Sigue | — |

### R2.3 Conflictos nuevos con ADR

| Pantalla | Texto exacto | ADR | Conflicto |
| --- | --- | --- | --- |
| Deportista notificaciones, Admin notificaciones, Admin inicio | "Documento por vencer · Certificado médico · vence el 20 de enero"; "3 documentos vencen esta semana." | 0036 | Los documentos no vencen |
| Grupo nuevo | "Choque: Sala 2 tiene otra clase a las 19:00 este día. Cambia la hora o la sala." | 0036 | No hay salas; el choque debe ser por entrenador/grupo |
| Grupo nuevo | "Disciplina · Porras"; sin modalidad ni nivel | 0008, 0010, 0023 | Porras es fase 2; el grupo es disciplina + modalidad + nivel |
| Editar paquete | "Modalidad · Gimnasia artística" | 0009 | Modalidad = Competitivo/Recreativo; Gimnasia es disciplina |
| Cuenta admin alta, entrenador alta, onboarding identidad | "Segundo apellido · Obligatorio" | 0006, 0036 | Es opcional |
| Documentos eliminar todos | "Escribe ELIMINAR para confirmar · Opcional" | 0033 | La confirmación escrita es obligatoria |
| Deportista inicio vacío | "AÚN NO TIENES UN PLAN / La academia configurará tu plan pronto." | 0013 | La deportista elige su plan; el vacío debe llevar a elegirlo (el texto del brief aplica solo si no hay paquetes para su nivel) |
| Términos menor + paso Acudiente | "Como es menor de edad, el acudiente debe aceptar los términos y completar estos datos." (paso 3, después del modal) | 0021 | Nombre, documento y parentesco del acudiente deben registrarse con la aceptación |
| Admin ficha pagos | "Pagado el 3 de diciembre / Pagado" | 0012, 0036 | Estado "Confirmado" |
| Reactivar | "Se restablece el acceso. Sus pagos y documentos siguen igual." | 0014, 0036 | Falso para "Retirada" (documentos ya borrados; debe re-subirlos) |
| Admin mi cuenta | "Usuario · admin.latinpro" | 0006 | El formato de usuario no admite puntos (nombre + apellido normalizados) |

### R2.4 Novedades sin ADR (preguntas)

| Texto exacto | Pregunta |
| --- | --- |
| "Registrar pago manual" (ficha pagos) | ¿El admin puede marcar un pago sin comprobante (efectivo)? ADR-0012 solo prevé comprobante |
| "Sofía Ramírez recuperará 1 crédito de este mes." | ¿Cancelar un personalizado devuelve el crédito? ¿Y si la deportista falta? |
| "No tiene clases personalizadas disponibles. Compra un paquete antes de agendar." | ¿Quién compra créditos a mitad de mes (la deportista solo cambia para el mes siguiente, ADR-0013)? |
| "Solicitar acceso" (salud restringida) | ¿Existe un flujo de solicitud de acceso? ADR-0036 ya da salud al entrenador de sus deportistas |
| "Administradora principal", "Coordinador de pagos" | ¿Hay subroles de admin o es solo un nombre? ¿Se impide dar de baja al último admin? |
| "Bloqueada · 5 intentos fallidos" | ¿Umbral 5 intentos y bloqueo de 15 min (brief)? ADR-0007 no fija números |
| "Enviado … / Sin entregar" | ¿Qué significa "entregado" en Web Push (aceptado por el servicio push vs. mostrado)? |
| "Máximo 10 MB" (documentos) vs "máximo 5 MB" (comprobantes) | ¿Límites por tipo de archivo? |
| "Comprados 8 / Agendados 5 / Tomados 3 / Restantes 3" + "Aún no tienes clases personalizadas agendadas." | Cifras contradictorias: definir fórmula (¿restantes = comprados − agendados?) |
| "Tiene 2 grupos asignados. Quedarán sin entrenador." | ¿Se permite dar de baja con grupos asignados o se bloquea? |
| "Tu primer pago aparecerá aquí cuando lo generemos para tu plan." | ¿Cuándo se genera el cobro del mes (día 1, al elegir plan)? |

### R2.5 Cobertura específica

| Tema | Estado | Detalle |
| --- | --- | --- |
| Centro de notificaciones (todos) | Parcial | Lista + "Nueva" + "Marcar todas como leídas"; sin vacío, cargando ni error; sin entrada en navegación |
| Auditoría | Parcial | Lista, filtro usuario y entidad, "SIN RESULTADOS"; falta fecha, vacío, error |
| Cuentas admin | Parcial | Lista, alta, baja ("Su historial de cambios se conserva."); falta credencial y errores de validación |
| Historial de recordatorios | Parcial | Tipo (Pago/Clase), deportista, fecha, estado de entrega, error; falta vacío y filtro por fecha |
| Desbloquear cuenta | Parcial | Lista + modal; falta toast de éxito y error |
| Reactivar deportista | Parcial | Modal con motivo; falta variante Retirada, toast y error |
| Créditos de personalizados | Parcial | Contadores y barra; falta vacío "sin créditos" y error; cifras inconsistentes |
| Estados de login | Falta | Ningún artboard |
| Onboarding acudiente/emergencia/salud | Parcial | Campos correctos (parentesco Madre…, segundo acudiente, EPS, tipo de sangre, nota de privacidad). Faltan errores y aviso de mayoría de edad |
| Admin Mi cuenta | Parcial | Solo lectura de usuario/contraseña OK; "Datos personales · Identidad y contacto" y "Foto de perfil · Cambiar o quitar" sin formulario ni casos |
| Agendar personalizados | Parcial | Formulario + sin créditos + cancelar; faltan reprogramar, lista próximos/pasados, choque del entrenador, éxito |
| Formularios de alta/edición admin | Parcial | Deportista, entrenador, admin, paquete, grupo; sin "Datos adicionales", "Es adulta", formulario de llave Bre-B ni de precio de personalizados |
| Archivo "Estados de carga y error" | Parcial | **Cargando:** skeleton genérico (`aria-busy`, mismo número de bloques en inicio, deportistas y pagos), no con la forma de cada contenido. **Error:** texto único "No pudimos cargar esta sección / Revisa tu conexión e inténtalo de nuevo. / Reintentar" (cumple). Falta: pagos y notificaciones de deportista (pagos solo en Sistema), vistas nuevas admin (auditoría, cuentas, notificaciones), onboarding, estados "sin conexión" por pantalla y "éxito" (toasts) |

### R2.6 Tokens y colores

Sin variables CSS (estilos en línea). Mismos colores que la revisión 1, más uno no reportado antes:

| Color | Uso | ADR-0031 | Contraste `#05070D` / `#0A0F1E` / sobre su fondo |
| --- | --- | --- | --- |
| `#FFD98A` | Texto del banner "Sin conexión · Tus cambios se guardan…" (fondo `rgba(74,54,8,.55)`) | No | 14.91 / 14.13 / 11.73 |

- El archivo de estados usa solo `#F4F8FF`, `#FFFFFF`, `#B9C6DD`, `#9FB0CC` y `#FF8A95` (títulos de error; 8.94 / 8.47);
  fondos `#05070D`, blancos translúcidos y `rgba(196,43,59,.14)` para la alerta de error.
- Siguen fuera de ADR-0031: `#B9C6DD`, `#D6E0F2`, `#E3EAF7`, `#7FF3FF`, `#F0CF8A`, `#FF8A95`, `#6B7C9C` (sin cambios de
  valor ni de contraste). Propuesta: sumar `warning-text` `#FFD98A` o unificar con `#F0CF8A` (13.42 / 12.72) en ADR-0031.
