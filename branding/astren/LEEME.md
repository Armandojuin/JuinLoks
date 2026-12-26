# Astren · marca (logo «Horizonte»)

Logo: fondo negro con una línea blanca fina en el centro que nace y se apaga en degradado por los extremos, con un brillo azul suave detrás. Representa el instante en que empieza el día y todo se ordena.
Sustituye al logo anterior de la estrella (sigue en el historial de git).

## Cambio directo en la app
`para-icons/` tiene los iconos con **los mismos nombres** que la carpeta `icons/` de la app: basta con copiarlos encima.

| Archivo | Uso |
|---|---|
| `para-icons/*` | Sustituyen a `icons/` (apple-touch-icon, favicon.svg, favicon-32, icon-192, icon-512, icon-512-maskable) |
| `png/app-store-1024.png` | Icono App Store (sin transparencia) |
| `png/apple-touch-icon-180/167/152/120.png`, `png/pwa-512/192.png` | Resto de tamaños |
| `astren-favicon.svg` | Favicon con la línea más gruesa para que se vea a 16–32 px |
| `astren-icono-redondeado.svg` / `-cuadrado.svg` | Icono vectorial |
| `astren-simbolo-oscuro.svg` / `-claro.svg` | Solo la línea (oscuro: blanca con brillo; claro: negra sin brillo) |
| `astren-logo-horizontal-oscuro.svg` / `-claro.svg` | Icono + nombre (nombre en vectores) |
| `astren-nombre-oscuro.svg` / `-claro.svg` | Solo el nombre |
| `astren-animacion.html`, `*.mp4` | Animación: la línea nace en el centro y se abre hacia los lados, se enciende el brillo, aparece «Astren · Tu vida, en orden.» |
| `astren-guia-de-marca.png` | Guía visual |

## La línea en SVG (viewBox 0 0 1024 1024)
```svg
<defs>
 <linearGradient id="l" gradientUnits="userSpaceOnUse" x1="192" y1="0" x2="832" y2="0">
  <stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".3" stop-color="#fff"/>
  <stop offset=".7" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
 <radialGradient id="halo" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#4fc3ff" stop-opacity=".35"/><stop offset="1" stop-color="#2348ff" stop-opacity="0"/></radialGradient>
 <filter id="blur" x="-20%" y="-400%" width="140%" height="900%"><feGaussianBlur stdDeviation="14"/></filter>
</defs>
<ellipse cx="512" cy="512" rx="330" ry="70" fill="url(#halo)"/>
<rect x="192" y="500" width="640" height="24" rx="12" fill="url(#l)" filter="url(#blur)" opacity=".8"/>
<rect x="192" y="507" width="640" height="10" rx="5" fill="url(#l)"/>
```

Colores: Noche `#000000`, Luz `#FFFFFF`, brillo Cielo `#4FC3FF` → Astro `#2348FF`, Tinta `#0A0B10` (para fondos claros). Tipografía: Geist SemiBold (títulos), Geist Regular (textos).
