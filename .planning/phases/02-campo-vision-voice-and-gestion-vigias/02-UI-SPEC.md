---
phase: "2"
slug: "campo-vision-voice-and-gestion-vigias"
status: approved
shadcn_initialized: false
preset: miv-alcaldia-xclipsy
created: "2026-12-10"
---

# Phase 2 — UI Design Contract (Sistema MIV Alcaldía · `xclipsy`)

> Contrato visual e interacción para `/campo` (YOLO + dictado Whisper), `/gestion` pestaña `Vigías` y `/consulta` (`AssistantDrawer` RAG + WhatsApp), respetando 100 % la identidad implementada por `xclipsy` en `apps/web/src/index.css`.

---

## Design System

| Property | Value |
|----------|-------|
| Tool | Tailwind CSS v4 + `@theme` tokens en `apps/web/src/index.css` |
| Preset | MIV Alcaldía de Barranquilla (`card-alcaldia`, `btn-pulso*`, `badge-clean`) |
| Component library | Componentes propios `apps/web/src/components/ui/` |
| Icon library | `PulsoIcon` (`apps/web/src/components/ui/PulsoIcon.tsx`) + `PulsoIconBadge` |
| Font | `"Fredoka"` (display/headings) + `"Inter"` (body/UI) |

---

## Component Inventory

Enumerated from `apps/web/src/components/ui/` and `apps/web/src/index.css` on `2026-12-10`.

| Component / Class | Import / Path | Usage |
|-------------------|---------------|-------|
| `PulsoIconBadge` | `apps/web/src/components/ui/PulsoIconBadge.tsx` | Cabeceras de tarjeta, métricas y amenazas (`tone`: `navy\|green\|yellow\|red\|sky\|amber`) |
| `PulsoIcon` | `apps/web/src/components/ui/PulsoIcon.tsx` | Íconos inline (`mapPin`, `shield`, `droplets`, `mountain`, `flame`, `alertTriangle`, `message`, `phone`, `bell`, `wifiOff`, `check`) |
| `threatVisual` | `apps/web/src/components/ui/iconBadgeTokens.ts` | Mapeo uniforme de amenaza → icono + tono + etiqueta |
| `.card-alcaldia` | `apps/web/src/index.css` | Tarjetas blancas `rounded-2xl border-navy-100 bg-white p-5` con `--shadow-card` |
| `.btn-pulso` + variantes | `apps/web/src/index.css` | Botones táctiles `min-h-[42px]` (`btn-pulso-primary`, `btn-pulso-tonal`, `btn-pulso-outline`) |
| `.badge-clean` | `apps/web/src/index.css` | Pastillas de estado redondeadas (`rounded-full px-2.5 py-0.5 text-xs font-semibold`) |

---

## Spacing Scale

Múltiplos de 4px alineados a diseño mobile-first (`min-width: 360px`):

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Gaps entre ícono y texto en badges |
| sm | 8px | Separación entre botones de acción |
| md | 16px | Padding móvil / `space-y-4` entre bloques |
| lg | 20px–24px | Padding de `.card-alcaldia` (`p-5`) y secciones |
| Touch target | `>= 44px` | Todo botón móvil en `/campo` y `AssistantDrawer` (`min-h-[44px]`/`48px`) |

---

## Typography

| Role | Font | Size | Weight |
|------|------|------|--------|
| Display / H1-H3 | `Fredoka` (`font-display`) | `18px–24px` | `600–700` |
| Body | `Inter` (`font-sans`) | `14px` (`16px`–`18px` en modo `AA+` de `AssistantDrawer`) | `400–500` |
| Badges / Meta | `Inter` | `11px–12px` | `600` |

---

## Color

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `#F2F5F9` / `#DCE6EE` (`--color-surface` + fondo topográfico MIV) | Lienzo base de vistas `/campo`, `/gestion` pestaña `Vigías` y `/consulta` |
| Secondary (30%) | `#FFFFFF` + borde `#D3DAE4` (`navy-100`) y texto `#142334` (`navy-600`) | Tarjetas `.card-alcaldia` y navegación |
| Accent (10%) | `#279B48` (`green-500`) + `#FFEA00` (`yellow-400` sobre `navy-600`) | CTAs de confirmación/voz/WhatsApp, focos `:focus-visible` y badges de marca |
| Destructive / Alert | `#EF4444` (`red-500`) / `#F59E0B` (`amber-500`) | Nivel crítico, rechazos/descartes y alertas de amenaza |

---

## Copywriting Contract

| Element | Copy |
|---------|------|
| `/campo` foto YOLO CTA | `Analizar foto en borde (sin guardar)` |
| `/campo` foto YOLO disclaimer | `La imagen se procesa en memoria y se descarta al instante (Ley 1581).` |
| `/campo` dictado voz CTA | `Dictar nota por voz` / `Detener dictado` |
| `/gestion` pestaña Vigías | `Vigías y Reportes` + badge numérico de pendientes |
| `/gestion` salto al mapa | `Ver zona en mapa 2.5D` |
| `/consulta` WhatsApp Bot CTA | `Asistente en WhatsApp` |
| `/consulta` Grupo Alertas CTA | `Canal comunitario de alertas` |
