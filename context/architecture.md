# Architecture Context

## Stack

| Layer | Technology | Role |
| --- | --- | --- |
| Runtime | Expo + React Native + TypeScript | Aplicación móvil multiplataforma y tipada |
| Navigation | Expo Router | Rutas, grupos autenticados y deep links |
| Safe areas | react-native-safe-area-context | Márgenes seguros en pantallas, navegación y overlays |
| UI | NativeWind | Estilos utilitarios consistentes para React Native |
| Builds & delivery | EAS Build / Submit / Update | Builds de Android/iOS y actualizaciones OTA |
| Backend | Supabase | Auth de cuenta única, PostgreSQL y Storage |
| Documentos | Edge Functions + Storage | Generación del PDF desde el snapshot y entrega por signed URL |
| Validation | Zod + React Hook Form | Validación y manejo de formularios |
| Server cache | TanStack Query | Lectura, caché e invalidación de datos remotos |
| Local state | Zustand | Preferencias y estado efímero, no datos de negocio |

## System Boundaries

- `app/` — rutas Expo Router y pantallas delgadas; no contiene reglas de negocio.
- `features/` — casos de uso por dominio (`contracts`, `clients`, `events`) con sus schemas, hooks y UI cercana.
- `components/` — componentes presentacionales reutilizables, sin conocimiento de Supabase.
- `lib/` — cliente Supabase, validadores, formateadores y manejo de errores compartidos.
- `stores/` — estado temporal de UI y preferencias; no duplica registros persistidos.
- `types/` — tipos compartidos, idealmente generados o alineados con el esquema de Supabase.
- `supabase/` — migraciones SQL, seed, políticas RLS y Edge Functions versionadas.
- `context/` — especificaciones vivas del producto; no se importa desde producción.

## Storage Model

- **PostgreSQL (Supabase)**: `clients`, `events`, `service_catalog`, `contract_templates`, `contracts`, `contract_payments`, `contract_documents`, `contract_audit_log`, `contract_counters` y `brand_settings`. Todos los registros de negocio incluyen `created_at` y `updated_at`; no existe una tabla de usuarios ni roles. `contracts` incluye `version` para bloqueo optimista.
- **Supabase Storage**: bucket privado `contract-documents` para PDFs generados y, si se aprueba el requisito, evidencias de firma. Los archivos se organizan por `contract_id` y versión, y se protegen con políticas equivalentes a las del contrato. Bucket privado `brand-assets` para `logo.png` y `signature.png`; solo la Edge Function lo lee con `service_role`. El logo y la firma de la representante son activos de marca versionados, no evidencia de firma del cliente.
- **SecureStore del dispositivo**: únicamente tokens de sesión gestionados por Supabase y secretos locales estrictamente necesarios; nunca contratos como fuente de verdad.

Los importes se guardan como enteros en céntimos para evitar errores de punto flotante. El pago se modela en `contract_payments` (append-only): el "a cuenta" y el saldo se derivan de `sum(amount_cents)` y nunca se editan como columnas del contrato. El saldo se calcula en servidor como `total_amount_cents − sum(pagos)`; un contrato no puede recibir pagos que superen el total. Un contrato conserva una instantánea de la plantilla y cláusulas para que cambios posteriores no alteren documentos históricos. La especificación detallada de campos impresos está en `context/contract-template.md`.

### Numeración y concurrencia

- `contract_counters` contiene una fila por serie (`series`, `next_value`) y se actualiza con `SELECT ... FOR UPDATE` dentro de la transacción que confirma el contrato.
- El número `N° 00001` se asigna una sola vez al pasar a `pendiente_de_firma`; los borradores no consumen número. Un rollback no consume el número, por lo que la serie es gapless.
- `contracts.version` empieza en 1 y se incrementa en cada mutación. Los `UPDATE` incluyen `version = version_esperada`; si no afectan filas, la app informa un conflicto y recarga el contrato en lugar de sobrescribirlo.

### Zona horaria y clientes

- La zona horaria de operación es `America/Lima`. `event.starts_at` se almacena como `timestamptz` y se presenta en `es-PE`.
- `client.phone_e164` se normaliza a E.164. Un índice no único permite buscar coincidencias; la app sugiere reutilizar un cliente existente, pero no bloquea números compartidos.
- Cada contrato referencia exactamente un `event_id`; no se admiten varios eventos dentro del mismo contrato.

### Configuración de marca

- `brand_settings` es una fila única con `business_name`, `phone`, `whatsapp`, `social_links` (JSONB), `logo_storage_path`, `signature_storage_path`, `updated_at`.
- Al confirmar un contrato, estos valores se copian a `template_snapshot.brand` para que los PDF históricos conserven la marca vigente al momento de la emisión. Las rutas apuntan al bucket privado `brand-assets`.
- La generación del PDF se bloquea si faltan logo, firma de la representante o datos de contacto obligatorios. Para snapshots anteriores al bucket `brand-assets`, la Edge Function usa las rutas actuales de `brand_settings` como fallback.
- Los placeholders de `assets/brand/` se suben al bucket como datos de desarrollo; los archivos oficiales los reemplazan sin cambios de código.

### Pagos

- `contract_payments` registra `contract_id`, `amount_cents`, `kind` (`deposit` | `balance`), `method` (`cash` | `yape` | `plin` | `bank_transfer` | `other`), `paid_at`, `note`, `created_at`.
- El primer pago suele ser el adelanto, pero el modelo admite cualquier secuencia de abonos.
- Al confirmar, `template_snapshot.financials` congela `paid_amount_cents` y `balance_cents`. El PDF usa esos valores; los abonos posteriores se reflejan en el detalle y la auditoría, no en el documento ya emitido. Para snapshots anteriores a Feature 005 se calculan los pagos actuales en la primera generación.

### Plantillas y documentos

- `contract_templates` guarda versiones inmutables (`version`, `conditions` en JSONB, `brand_snapshot`, `is_active`). Ajustes crea una versión nueva; nunca actualiza una existente. Solo una versión está activa.
- La creación de versiones usa la RPC `create_contract_template_version`, que valida las condiciones, serializa al propietario con un advisory lock y desactiva la versión anterior en la misma transacción.
- `service_catalog` se administra desde Ajustes con `insert`/`update` bajo RLS. Un paquete se desactiva (`is_active = false`) en lugar de eliminarse; el formulario de contratos solo lista los activos.
- `contracts` referencia `template_id` y guarda `template_snapshot` al confirmar.
- `contract_documents` registra `contract_id`, `storage_path`, `sha256`, `template_version` y `generated_at`; su escritura está reservada a la Edge Function con `service_role`.
- El PDF lo genera la Edge Function `generate-contract-pdf` desde el snapshot y se entrega con signed URL de 15 minutos; la app ofrece apertura/descarga y compartir por la hoja nativa, que incluye WhatsApp.
- La generación es idempotente por `(contract_id, template_version)`: si el documento ya existe, se devuelve el registro y una nueva signed URL sin crear otro archivo.
- El PDF se almacena en `contract-documents/<contract_id>/v<template_version>/contrato-<numero>.pdf` y usa fuentes estándar (`Times-Roman` para cuerpo y `Helvetica-Bold` para títulos) para no depender de fuentes embebidas en el MVP.
- La Edge Function verifica el JWT con `auth.getUser()` y que `owner_id` coincida con `auth.uid()`; la `service_role` key nunca sale del servidor.

### Entornos y activos

- El MVP usa un proyecto Supabase remoto; las migraciones se versionan en `supabase/migrations` y se aplican con Supabase CLI. Docker local es opcional.
- Las variables públicas `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY` viven en `.env.local` y en EAS; `SUPABASE_SERVICE_ROLE_KEY` solo existe en Edge Functions y secretos del servidor.
- Los activos visuales de la app viven en `assets/brand/` (`logo.png`, `signature.png`, iconos, splash y favicon). Los placeholders de desarrollo deben sustituirse por los archivos oficiales antes de producción.
- El PDF no lee `assets/brand/` directamente: usa `brand-assets/logo.png` y `brand-assets/signature.png`, referenciados en `brand_settings` y copiados al snapshot.
- Las Edge Functions reciben `SUPABASE_URL`, `SUPABASE_ANON_KEY`/`SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SERVICE_ROLE_KEY`/`SUPABASE_SECRET_KEY` desde el runtime de Supabase; no se versionan secretos.

## Single-Operator Access Model

- Existe una única cuenta propietaria de Supabase Auth para la responsable de Anggely Kids.
- La app ofrece únicamente inicio de sesión, cierre de sesión y recuperación de contraseña para esta cuenta; no hay registro abierto, perfiles, roles, invitaciones ni administración de usuarios.
- Cada registro se vincula a `auth.uid()` mediante `owner_id`. RLS permite que solo la cuenta propietaria consulte o modifique los datos.
- La bitácora registra acción, momento y cambios; no requiere distinguir actores porque la operación es individual.
- La misma cuenta puede iniciar sesión en un teléfono nuevo o tras una reinstalación y recuperar sus contratos, documentos y catálogo.
- El cliente móvil nunca incorpora la `service_role` key. El número definitivo se asigna en una función de base de datos transaccional y la generación del documento protegido se hace en una Edge Function; ninguna de las dos se ejecuta desde el cliente.

## Invariants

1. Toda lectura o mutación de información de clientes y contratos requiere la sesión de la cuenta propietaria y pasa por RLS.
2. Un contrato en `firmado` es inmutable en sus términos comerciales; las correcciones se representan anulando el contrato y creando uno nuevo enlazado (`supersedes_contract_id`).
3. El número de contrato se asigna una vez al confirmar, no se reutiliza y la serie es gapless; un contrato cancelado o anulado conserva su número.
4. Cada cambio de estado y toda modificación relevante genera una entrada de auditoría con acción y fecha.
5. El PDF o documento generado se asocia a una versión/snapshot del contrato, nunca a datos mutables sin identificar.
6. Las claves secretas, incluida `SUPABASE_SERVICE_ROLE_KEY`, nunca se incluyen en la app ni en EAS public environment variables.
7. La suma de pagos de un contrato nunca supera el monto total acordado; el saldo siempre es derivado.
8. Las versiones de plantilla son inmutables: un cambio de condiciones produce una versión nueva.
9. Toda mutación de un contrato verifica la `version` esperada; un conflicto se informa y nunca se resuelve por last-write-wins.
10. Un contrato firmado conserva el `brand_snapshot` y el `template_snapshot` vigentes al confirmarse.

## Contract States

`borrador` → `pendiente_de_firma` → `firmado`

Estados alternativos: `cancelado` (no llegó a firmarse), `anulado` (se corrige un contrato firmado) y `archivado` (oculto de las listas activas). La anulación exige motivo y fecha, y el contrato de reemplazo se crea duplicando el original como `borrador`.

## Data Retention

- No hay purga automática en el MVP. Los contratos se archivan en lugar de eliminarse.
- La retención operativa prevista es de 5 años desde la firma, con revisión manual posterior. Esta política debe validarse con asesoría legal (Ley 29733) antes de producción.
- No se exportan CSV/ZIP en el MVP; la recuperación depende de los backups de Supabase y de los PDFs almacenados.

## Core Data Relationships

```text
cuenta propietaria (1) ── posee ──< contracts >── (1) clients
                                      |
                                      ├── (1) events
                                      ├── (1) contract_templates [versión/snapshot]
                                      ├── (N) contract_payments
                                      ├── (N) contract_documents
                                      └── (N) contract_audit_log

contract_counters (1 fila por serie)
brand_settings (1 fila de configuración de marca)
```
