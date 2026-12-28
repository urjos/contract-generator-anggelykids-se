# Feature Spec 006 — Plantillas versionadas y catálogo administrable

## Metadata

| Campo      | Valor                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------- |
| ID         | 006                                                                                           |
| Estado     | Cerrada; verificada manualmente en Android el 2026-12-28                                     |
| Fase       | 6 — Plantillas y catálogo                                                                     |
| Depende de | Feature 003: snapshot y confirmación; Feature 004b: Ajustes de marca                          |
| Habilita   | Editar condiciones contractuales y paquetes sin tocar la app ni contratos históricos          |
| Fecha      | 2026-12-12                                                                                    |
| Contexto   | `architecture.md`, `contract-template.md`, `code-standards.md`, `ui-context.md`                |

## 1. Problema

La plantilla de condiciones y el catálogo de paquetes existen en la base de datos y se usan al
confirmar contratos, pero la responsable no puede modificarlos desde la app. Para cambiar una
condición o un precio habría que editar la base de datos. Ajustes muestra una tarjeta
“Próximamente” en lugar de una administración real.

Además, editar una plantilla no puede alterar contratos ya confirmados. Las condiciones emitidas
viven en `template_snapshot`; cualquier cambio debe producir una versión nueva de plantilla. El
catálogo tampoco puede borrar paquetes usados históricamente: debe permitir activarlos o
desactivarlos.

## 2. Objetivo

Permitir que la cuenta propietaria administre desde Ajustes:

- las condiciones de la plantilla contractual, creando una versión inmutable nueva y dejando una
  sola versión activa;
- el catálogo de paquetes, creando, editando, activando y desactivando ítems con precio,
  categoría, descripción, duración y orden;
- sin modificar contratos confirmados, snapshots ni documentos ya emitidos.

## 3. Alcance

### Incluye

- Migración con la RPC transaccional `create_contract_template_version(p_conditions jsonb)`.
- Validación en servidor de condiciones: arreglo JSON no vacío de textos no vacíos, con límites.
- Desactivación atómica de la versión activa anterior y creación de la siguiente versión.
- Pruebas pgTAP de versionado, permisos y catálogo.
- Dominio `features/templates` con tipos, schema Zod, servicio y hooks de TanStack Query.
- Sección **Plantilla del contrato** en Ajustes: versión activa, condiciones actuales, edición como
  nueva versión e historial de versiones.
- Dominio `features/catalog` ampliado con listado completo, creación, edición y activación.
- Sección **Catálogo de paquetes** en Ajustes con formulario modal y acciones por ítem.
- Etiquetas de categorías de servicio en español.
- Mensajes de producto para errores de duplicado, validación y permisos.
- Actualización de `architecture.md`, `contract-template.md` y `progress-tracker.md`.

### No incluye

- Editar una versión de plantilla ya emitida.
- Borrar versiones de plantilla o ítems del catálogo.
- Reordenar por arrastrar y soltar; el orden se edita numéricamente.
- Eliminar el bloque de marca del PDF o cambiar su estructura.
- Regenerar PDFs ya emitidos con la nueva plantilla.
- Firma gráfica, multiusuario o permisos por rol.
- Migrar contratos históricos a la nueva versión activa.

## 4. Decisiones aplicadas

### 4.1 Versiones inmutables

- `contract_templates` conserva `conditions` como arreglo JSON de textos.
- Guardar cambios no hace `UPDATE` de `conditions`: crea una fila nueva con `version = max + 1`.
- La RPC desactiva la versión activa anterior y activa la nueva dentro de la misma transacción.
- El trigger `enforce_template_immutability` sigue impidiendo cambiar `conditions`, `version`,
  `brand_snapshot`, `owner_id` o `created_at` de una fila existente.
- Los contratos ya confirmados conservan el `template_snapshot` emitido; el nuevo PDF de un
  contrato antiguo sigue usando su versión original.

### 4.2 RPC de plantilla

- Firma: `create_contract_template_version(p_conditions jsonb) returns public.contract_templates`.
- `security definer` con `search_path = public, pg_temp`.
- Exige `auth.uid()` no nulo y opera solo sobre el propietario autenticado.
- Valida que `p_conditions` sea un arreglo JSON con 1 a 30 elementos de texto, cada uno entre 1 y
  2000 caracteres después de recortar espacios.
- Serializa creaciones concurrentes con un advisory lock por propietario.
- Devuelve la fila creada y activa.
- `authenticated` recibe `EXECUTE`; `anon` y `public` no.

### 4.3 Catálogo

- El catálogo se administra con `insert`/`update` directos bajo RLS ya existente.
- No se elimina un paquete: `is_active = false` lo retira de la creación de contratos.
- La app de creación de contratos sigue consultando solo ítems activos; Ajustes consulta todos.
- El índice único `(owner_id, category, lower(name))` evita duplicados dentro de la categoría.
- Los contratos existentes conservan su descripción y precio porque los copian como snapshot.

### 4.4 UI de Ajustes

- **Plantilla del contrato**:
  - muestra la versión activa y sus condiciones numeradas;
  - el botón **Editar condiciones** abre un campo multilínea con una condición por línea;
  - **Guardar nueva versión** valida y crea la siguiente versión;
  - el aviso explica que los contratos confirmados no cambian;
  - el historial lista versiones anteriores con su estado y fecha, sin permitir editarlas.
- **Catálogo de paquetes**:
  - lista todos los ítems, incluidos los inactivos, con categoría, precio y estado;
  - **Agregar paquete** y **Editar** abren una hoja modal con el formulario;
  - **Activar / Desactivar** cambia solo `is_active`;
  - las mutaciones invalidan el catálogo activo que usa el formulario de contratos.

### 4.5 Errores

| Código                | Mensaje de producto                                                        |
| --------------------- | -------------------------------------------------------------------------- |
| `invalid_input`       | Revisa las condiciones e inténtalo de nuevo.                               |
| `contract_forbidden`  | Inicia sesión nuevamente para modificar la plantilla.                      |
| `42501`               | No tienes permiso para realizar esta operación.                            |
| `23505` (catálogo)    | Ya existe un paquete con ese nombre en la categoría seleccionada.          |
| `23514` (catálogo)    | Revisa el precio, la duración y el orden del paquete.                      |
| sin conexión          | No pudimos conectar. Revisa tu conexión e inténtalo de nuevo.              |

## 5. Historias de usuario

1. Como responsable, quiero cambiar el texto de las condiciones desde Ajustes sin tocar la base de
   datos.
2. Como responsable, quiero que el cambio cree una versión nueva y deje inactiva la anterior.
3. Como responsable, quiero revisar la versión activa y el historial antes de cambiar condiciones.
4. Como responsable, quiero crear paquetes nuevos y corregir precios o descripciones existentes.
5. Como responsable, quiero desactivar un paquete sin borrarlo ni alterar contratos anteriores.
6. Como desarrollador, quiero que la app no pueda editar ni borrar versiones emitidas.

## 6. Contratos de datos

### 6.1 RPC de plantilla

Solicitud:

```json
{ "p_conditions": ["Primera condición", "Segunda condición"] }
```

Respuesta: fila `contract_templates` recién creada, con `is_active = true`.

### 6.2 Catálogo

- Lectura de administración: todos los ítems del propietario ordenados por categoría, `sort_order`
  y nombre.
- Alta: `category`, `name`, `description`, `price_cents`, `duration_minutes`, `sort_order`,
  `is_active`.
- Edición: mismos campos sobre un `id` existente.
- Activación: `update service_catalog set is_active = ...` sobre el ítem propio.

## 7. Archivos

```text
supabase/
  migrations/
    20261103001100_template_versions_and_catalog.sql
    20261103001200_template_version_function_fix.sql
  tests/
    008_templates_and_catalog.test.sql
features/templates/
  template-types.ts
  template-schemas.ts
  template-errors.ts
  template-service.ts
  use-templates.ts
  components/template-settings.tsx
features/catalog/
  catalog-types.ts
  catalog-schemas.ts
  catalog-errors.ts
  catalog-labels.ts
  catalog-service.ts                    # listado completo y mutaciones
  use-catalog.ts
  components/catalog-settings.tsx
  components/catalog-item-form.tsx
app/(tabs)/settings.tsx
context/
  feature-specs/006-plantillas-y-catalogo.md
  architecture.md
  contract-template.md
  progress-tracker.md
```

## 8. Verificación

### 8.1 Automática

```bash
npm run typecheck
npm run lint
npm run export:android
npm run db:push:remote
npm run db:types:remote
npm run db:test:remote
```

- `typecheck` valida servicios, hooks y formularios.
- `lint` no debe reportar errores nuevos.
- Las pruebas pgTAP validan versión activa única, inmutabilidad, permisos y catálogo.
- Los tipos generados incluyen la nueva RPC.

### 8.2 Manual en Android

1. Abrir Ajustes y revisar la versión activa de la plantilla.
2. Editar condiciones y guardar; comprobar que sube la versión y la anterior queda inactiva.
3. Confirmar que un contrato ya confirmado conserva sus condiciones al abrir su PDF.
4. Crear un paquete, editarlo y activarlo/desactivarlo.
5. Verificar que el formulario de contrato solo sugiere paquetes activos.
6. Comprobar que un contrato existente conserva su descripción y precio.

Resultado: verificación manual completada y confirmada por la responsable el 2026-12-28.

## 9. Criterios de aceptación

1. Guardar condiciones crea una versión nueva y deja exactamente una activa.
2. Las versiones anteriores no se modifican ni se eliminan.
3. Los contratos confirmados y sus snapshots no cambian por una nueva versión.
4. El catálogo permite crear, editar, activar y desactivar ítems propios.
5. Un paquete inactivo no aparece en el formulario de creación de contratos.
6. Los errores de duplicado y validación se muestran en español.
7. `typecheck`, `lint`, `export:android`, migraciones y pgTAP pasan.
8. `progress-tracker.md` queda actualizado.

## 10. Riesgos y mitigaciones

| Riesgo                                                        | Mitigación                                                                 |
| ------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Dos dispositivos crean la misma versión a la vez              | Advisory lock por propietario y restricción única `(owner_id, version)`.    |
| El cliente modifica condiciones ya emitidas                   | Trigger de inmutabilidad y RPC que solo inserta versiones nuevas.          |
| Se borra un paquete usado por contratos                       | No hay `DELETE`; la UI solo desactiva.                                     |
| El formulario de contrato muestra paquetes inactivos          | El listado de creación filtra `is_active = true`.                          |
| El nuevo formato de condiciones rompe el PDF                  | Se mantiene el arreglo de textos esperado por la Edge Function.            |
| Condiciones enormes o vacías afectan el documento             | Validación en cliente y en servidor con límites explícitos.                |

## 11. Checklist de implementación

- [x] Crear la migración `01100` con `create_contract_template_version`.
- [x] Corregir la normalización de condiciones en la migración `01200`.
- [x] Agregar pruebas pgTAP de plantillas y catálogo.
- [x] Implementar dominio, hooks y UI de plantillas.
- [x] Implementar dominio, hooks y UI de catálogo.
- [x] Integrar ambas secciones en Ajustes.
- [x] Aplicar la migración y regenerar `types/database.ts`.
- [x] Actualizar `architecture.md`, `contract-template.md` y `progress-tracker.md`.
- [x] Ejecutar typecheck, lint, export y pruebas.
- [x] Verificar manualmente en Android el versionado de plantilla, el historial y la conservación de contratos confirmados.
- [x] Verificar manualmente en Android el alta, edición y activación/desactivación de paquetes y la conservación del snapshot de contratos.

Resultado: migraciones `01100` y `01200` aplicadas; `types/database.ts` regenerado; `typecheck`, `lint` y `export:android` en verde; `008` con 25 aserciones y las ocho suites pgTAP pasan (211 aserciones); verificación manual en Android completada y confirmada. Feature 006 cerrada.

## 12. Siguiente feature

Feature 007: pendiente de definir. Candidatos: reverso de pagos con motivo, ajustes de retención o
exportación operativa.
