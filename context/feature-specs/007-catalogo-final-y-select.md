# Feature Spec 007 — Catálogo final, Select reutilizable y filtro por categoría

## Metadata

| Campo      | Valor                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------- |
| ID         | 007                                                                                       |
| Estado     | Implementada; migración aplicada; pendiente verificación manual en Android                |
| Fase       | 7 — Catálogo final y controles de selección                                               |
| Depende de | Feature 006: catálogo administrable; Feature 004: formularios de contratos y pagos         |
| Habilita   | Catálogo completo desde la operación real y selección consistente en todos los formularios |
| Fecha      | 2026-12-28                                                                                |
| Contexto   | `architecture.md`, `code-standards.md`, `ui-context.md`, `packages-data.ts`                |

## 1. Problema

El catálogo remoto solo contiene los seis paquetes clásicos de referencia, sin descripción ni
duración, y conserva residuos de la verificación de la Feature 006. La operación necesita el
catálogo completo de Anggely Kids con las categorías y paquetes vigentes.

Además, los formularios usan `OptionChips` para seleccionar una sola opción. En formularios con
varias opciones o dentro de hojas modales los chips ocupan demasiado espacio y no siguen un patrón
único. En Ajustes, el catálogo muestra todos los paquetes mezclados, lo que dificulta encontrar y
editar un ítem cuando el catálogo crece.

## 2. Objetivo

- Cargar el catálogo final en `service_catalog` a partir de los datos de `constants/packages-data.ts`,
  usando solo los campos que el modelo requiere.
- Sustituir todos los usos de `OptionChips` por un componente `Select` reutilizable y accesible.
- Filtrar el catálogo de Ajustes por categoría para mostrar solo los paquetes de la categoría
  elegida, con opción de ver todas.

## 3. Alcance

### Incluye

- Migración `20261228000100_final_catalog.sql` que reemplaza los ítems de referencia y carga los
  14 paquetes finales para el propietario existente.
- Actualización de `supabase/seed.sql` con el catálogo final para instalaciones nuevas.
- Componente reutilizable `components/ui/select.tsx` con etiqueta, valor, placeholder, ayuda,
  error, estado deshabilitado y selección mediante hoja modal.
- Reemplazo de `OptionChips` en:
  - categoría del formulario de paquete en Ajustes;
  - tipo de evento del formulario de borrador;
  - tipo y método de pago del formulario de registro de pago.
- Eliminación de `components/ui/option-chips.tsx` al no quedar usos.
- Filtro por categoría en `CatalogSettings`, con categoría inicial `classic_themed` y opción
  **Todas las categorías**.
- Al crear un paquete con un filtro de categoría activo, el formulario inicia en esa categoría.
- Actualización de `progress-tracker.md`.

### No incluye

- Cambiar el esquema de `service_catalog` ni agregar campos de imagen, color o destacado.
- Sincronización automática desde la web pública.
- Búsqueda por texto dentro del catálogo de Ajustes.
- Reordenar por arrastrar y soltar.
- Cambiar el contrato de la RPC de plantillas.

## 4. Decisiones aplicadas

### 4.1 Catálogo final

- Cada paquete de `constants/packages-data.ts` se mapea a `service_catalog` así:
  - `category`: `clasicos` → `classic_themed`, `huntrix` → `huntrix`,
    `sensorial` → `sensory_stimulation`; no hay ítems navideños en la fuente.
  - `name`: nombre visible del paquete.
  - `description`: resumen generado con `Incluye: …`, `Regalos: …` y `Cortesías: …` cuando
    corresponden, en el mismo orden de la fuente.
  - `price_cents`: `price * 100`.
  - `duration_minutes`: conversión de `1h 30 min`, `2h`, `2h 30 min` o `1h 45 min` a minutos.
  - `sort_order`: consecutivo por categoría según el orden de la fuente.
  - `is_active`: `true`.
- No se usan `primaryColor`, `secondaryColor`, `image1`, `image2`, `featured`, `priceLabel` ni los
  identificadores internos de la fuente.
- La migración elimina los ítems de referencia antiguos (**Básico**) y el residuo **Prueba 006**
  del propietario, y hace upsert del catálogo final por `(owner_id, category, lower(name))`.
- Los contratos existentes no se alteran porque conservan su propio snapshot.

### 4.2 Select reutilizable

- `Select<T extends string>` recibe `options`, `value`, `onChange`, `label`, `placeholder`,
  `error`, `hint`, `required`, `disabled` y `modalTitle`.
- Muestra el valor seleccionado en un control táctil de al menos 44 pt con icono de despliegue.
- Al pulsar abre un `ModalSheet` con las opciones; la selección se marca con icono y estado
  accesible `selected`.
- Al elegir una opción se actualiza el valor y se cierra la hoja.
- Muestra error o ayuda debajo del control con el mismo patrón visual de `TextField`.

### 4.3 Filtro de catálogo en Ajustes

- `CatalogSettings` agrega un `Select` de categoría antes del listado.
- Opciones: **Todas las categorías** y las categorías del enum de servicio.
- Valor inicial: `classic_themed` para no mostrar todos los paquetes de golpe.
- El contador y la lista se calculan sobre los ítems filtrados; el estado vacío distingue entre
  catálogo vacío y categoría sin paquetes.

## 5. Historias de usuario

1. Como responsable, quiero ver el catálogo completo con descripciones, precios y duraciones.
2. Como responsable, quiero filtrar los paquetes de Ajustes por categoría para ubicarlos rápido.
3. Como responsable, quiero elegir tipo de evento, tipo de pago, método de pago y categoría desde
   un control cómodo y consistente.
4. Como desarrollador, quiero un único componente de selección reutilizable y sin chips duplicados.

## 6. Archivos

```text
components/ui/select.tsx
features/catalog/components/catalog-settings.tsx
features/catalog/components/catalog-item-form.tsx
features/catalog/catalog-schemas.ts
features/contracts/components/draft-form.tsx
features/contracts/components/payment-form.tsx
supabase/migrations/20261228000100_final_catalog.sql
supabase/seed.sql
context/feature-specs/007-catalogo-final-y-select.md
context/progress-tracker.md
```

Se elimina `components/ui/option-chips.tsx`.

## 7. Verificación

### 7.1 Automática

```bash
npm run typecheck
npm run lint
npm run export:android
npm run db:push:remote
npm run db:test:remote
```

- `typecheck` valida genéricos del `Select` y los formularios.
- `lint` no reporta errores nuevos.
- La migración deja 14 paquetes finales activos y sin los residuos de seed.
- Las suites pgTAP existentes continúan pasando.

### 7.2 Manual en Android

1. Abrir Ajustes y comprobar que el catálogo inicia filtrado en **Clásicos y temáticos**.
2. Cambiar el filtro a **Todas las categorías** y revisar los 14 paquetes.
3. Crear, editar y activar/desactivar un paquete usando el nuevo `Select` de categoría.
4. Crear o editar un borrador y elegir **Tipo de evento** desde el `Select`.
5. Registrar un pago y elegir **Tipo de pago** y **Método de pago** desde el `Select`.
6. Verificar que al elegir un paquete del catálogo se precargan descripción y monto.

## 8. Criterios de aceptación

1. `service_catalog` contiene los 14 paquetes de `packages-data.ts` con categoría, nombre,
   descripción, precio en céntimos, duración y orden correctos.
2. No quedan referencias a `OptionChips` en el proyecto.
3. Todos los formularios usan el `Select` reutilizable.
4. `CatalogSettings` filtra por categoría y permite ver todas.
5. `typecheck`, `lint` y `export:android` pasan; pgTAP continúa en verde.
6. `progress-tracker.md` queda actualizado.

## 9. Checklist de implementación

- [x] Crear la migración del catálogo final y actualizar el seed.
- [x] Crear `components/ui/select.tsx` y aplicar sus estilos accesibles.
- [x] Reemplazar `OptionChips` en catálogo, borrador y pagos; eliminar el componente obsoleto.
- [x] Agregar el filtro de categoría en `CatalogSettings`.
- [x] Aplicar la migración al remoto y verificar el catálogo (14 paquetes activos: 6 clásicos, 3 Huntrix, 5 sensoriales).
- [x] Ejecutar `typecheck`, `lint`, `export:android` y `db:test:remote` (8 suites pgTAP en verde).
- [x] Actualizar `progress-tracker.md`.
- [ ] Verificar manualmente en Android el filtro, el `Select` y el catálogo final.

Resultado: migración `20261228000100` aplicada; catálogo final con 14 paquetes activos; `OptionChips` eliminado y reemplazado por `Select`; `typecheck`, `lint`, `export:android` y pgTAP en verde. Pendiente la verificación manual en Android.
