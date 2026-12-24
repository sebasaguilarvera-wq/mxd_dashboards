# MXD Dashboards

Orden común de los tableros (aprobado por Sebastian el 24-dic-2026, estilos en `assets/molde.css`): 1 la respuesta · 2 los 4 números · 3 qué pasó en el tiempo, con rayas de lo que cambiamos (`Razones.rayar`) · 4 dónde se pierde la gente · 5 qué deja más · 6 qué hacer · detalle cerrado al fondo. Las ventas son de clientes: `trab: true` en `api/_pedidos.js` marca las compras de trabajadores. Copia de antes del cambio: rama `respaldo/2026-12-24-antes-del-orden-nuevo`.

Tableros de MXD en un solo sitio, desplegado en Vercel.

| Ruta | Tablero | Datos |
|---|---|---|
| `/resumen` | Ganancia por canal y semana (Saga CW, Saga Samsara/Cocoon, web por Meta, Google y otros) | `/api/meta` + `/api/saga`; costos en `assets/costos_cw.js` y `assets/costos_angeltex.js`, delivery y Falabella Media en `assets/saga_cargos.js`, reglas en `assets/margen.js` |
| `/falabella` | Falabella (Classic World, Samsara y Cocoon) con marca arriba: cuánto nos dejó, venta por venta, pauta y qué hacer. `/saga-cw`, `/saga-angeltex` y `/saga-pauta` redirigen aquí | `/api/falabella` y `/api/saga`; reglas de margen en `assets/margen.js` |
| `/organico` | SEO web · Google gratis y Shopping, con filtro de marca (`?marca=`) | `/api/organico` (Search Console + GA4) y `/api/shopping` (Merchant Center); marca de cada página en `api/_marcas.js` |
| `/web` | SEO web · Ventas de la web (Shopify + GA4), con el mismo filtro de marca | En vivo vía `/api/web` (caché 15 min); ventas por canal según el recorrido del pedido en Shopify (`api/_pedidos.js`) |
| `/pauta` | Pauta en prueba (semáforo por campaña) | `/api/saga?m=angeltex` + `/api/pauta` (Shopify con origen, visitas de Meta en GA4, gasto de Meta si hay token); fechas y presupuestos en `assets/pauta_config.js` |
| `/meta` | Meta Ads para ventas: KPIs, ¿Qué anuncio es bueno?, inversión por campaña, embudo píxel → Shopify, anuncios del período, evolución diaria y mensual | `/api/meta_panel?desde=&hasta=` (Graph API si hay token + Shopify + GA4); reglas en `assets/pauta_config.js`; textos y fotos por anuncio en `assets/anuncio_bueno.json` |
| `/anuncios` | Anuncios · los dos bloques de anuncios de `/meta` en su propia sección, uno por pestaña: Anuncios del período y Análisis de sesiones (`?ver=sesiones`). Es la misma página `meta/index.html` (rewrite en `vercel.json`), así que un cambio vale para las dos | Los mismos de `/meta` |

## Variables de entorno en Vercel

| Variable | Para qué |
|---|---|
| `SHOPIFY_STORE_DOMAIN` | `mxd-6202.myshopify.com` |
| `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET` | App de Shopify (client credentials) |
| `GA4_PROPERTY_ID` | Propiedad GA4 MXD Web |
| `GA4_SERVICE_ACCOUNT_JSON` | JSON de la cuenta de servicio (texto o base64) |
| `FALABELLA_API_KEY` | API key de Seller Center |
| `FALABELLA_USER_ID` | Seller ID de Falabella (va en el User-Agent) |
| `META_ACCESS_TOKEN`, `META_AD_ACCOUNT_ID` | Gasto de Meta en vivo en `/meta`, `/resumen` y `/pauta` (token de usuario del sistema con `ads_read`; cuenta `1411544431156016`). Tras agregarlas o cambiarlas hay que redesplegar |

El botón **Actualizar** de cada tablero salta la caché y trae los datos al momento.

Las claves nunca van en el código.

## Actualizar delivery y Falabella Media (cada lunes)

1. Descargar de Seller Center el reporte de transacciones y el reporte de campaña de Falabella Media.
2. Si hubo campaña, sumarla a la lista `MEDIA` de `scripts/saga_cargos.py`.
3. Correr `python3 scripts/saga_cargos.py <reportes de transacciones .csv>` y subir `assets/saga_cargos.js`.

## UTM para Meta

En cada anuncio, en **Parámetros de URL**:
`utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_term={{adset.name}}&utm_content={{ad.name}}`
