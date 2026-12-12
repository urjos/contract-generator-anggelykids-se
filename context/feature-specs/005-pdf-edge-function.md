# Feature Spec 005 — PDF desde el snapshot y Edge Function

## Metadata

| Campo      | Valor                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------- |
| ID         | 005                                                                                         |
| Estado     | Implementada y verificada en Android                                                        |
| Fase       | 5 — Documento contractual                                                                   |
| Depende de | Feature 003: snapshot y operaciones; Feature 004: detalle del contrato                      |
| Habilita   | Entrega del contrato al cliente por descarga y WhatsApp                                     |
| Fecha      | 2026-11-10                                                                                  |
| Contexto   | `architecture.md`, `contract-template.md`, `code-standards.md`, `progress-tracker.md`       |

## 1. Problema

El contrato confirmado ya conserva un `template_snapshot` con condiciones, cliente, evento y marca, pero no existe un documento compartible. La responsable sigue dependiendo de rehacer el formato o de enviar capturas. La app necesita un PDF estable, generado en servidor desde el snapshot inmutable, almacenado en Supabase Storage y entregado con una URL firmada de corta duración.

## 2. Objetivo

Implementar el flujo completo del documento contractual:

- generar un PDF A4 desde el `template_snapshot` del contrato confirmado;
- registrar el documento en `contract_documents` con su hash SHA-256;
- almacenar el PDF en el bucket privado `contract-documents`;
- entregarlo a la app con una signed URL temporal;
- permitir abrirlo/descargarlo y compartirlo por la hoja nativa de Android, que incluye WhatsApp;
- impedir la generación si el contrato no está confirmado o si faltan logo, firma o datos de contacto de marca.

La generación ocurre en la Edge Function `generate-contract-pdf`, nunca en el cliente.

## 3. Alcance

### Incluye

- Migración para el bucket privado `brand-assets` y para enriquecer el snapshot con el estado financiero al confirmar.
- Edge Function `generate-contract-pdf` en Deno con `pdf-lib`.
- Resolución de logo y firma desde el snapshot (bucket `brand-assets`) con fallback a la configuración de marca actual para contratos históricos sin rutas.
- Generación idempotente: un documento por contrato y versión de plantilla.
- Hash SHA-256 y registro en `contract_documents`.
- Signed URL de corta duración para descarga y compartición.
- Servicio de app `contract-document-service.ts` y hooks de TanStack Query.
- Sección **Documento** en el detalle del contrato con estado, generación, apertura y compartición.
- Traducción de errores de la Edge Function a mensajes de producto.
- Pruebas pgTAP del bucket, del snapshot financiero y de los permisos de `contract_documents`.
- Actualización de `architecture.md`, `contract-template.md`, `assets/brand/README.md` y `progress-tracker.md`.

### No incluye

- Firma gráfica del cliente o captura de evidencia.
- Edición de la plantilla o de las condiciones desde la app.
- Envío automático por WhatsApp Business API; se usa la hoja nativa del sistema.
- Regeneración de un PDF ya emitido con datos distintos.
- Exportación masiva, impresión directa o almacenamiento público.
- Cambios visuales avanzados de la plantilla; se mantienen fuentes estándar `Times-Roman` y `Helvetica-Bold`.

## 4. Decisiones aplicadas

### 4.1 Momento y fuente del documento

- El PDF solo se genera si `contracts.template_snapshot` existe y `confirmed_at` no es nulo.
- La fuente es exclusivamente el snapshot para condiciones, cliente, evento y marca.
- El número de contrato y las fechas de firma se leen del contrato porque son inmutables después de confirmar.
- El documento se genera una sola vez por `(contract_id, template_version)`. Si ya existe, la función devuelve el registro y una nueva signed URL sin volver a crear el archivo.

### 4.2 Snapshot financiero

- `build_contract_snapshot` se reemplaza para incluir `financials.paid_amount_cents` y `financials.balance_cents` al momento de confirmar.
- La Edge Function usa esos valores si existen.
- Para snapshots anteriores a esta feature, calcula los pagos actuales como fallback; el PDF queda congelado en el primer documento generado gracias a la unicidad por versión.
- El PDF imprime `Monto acordado`, `Movilidad incluida` (si aplica), `A cuenta` y `Saldo`.

### 4.3 Marca y activos

- Se crea el bucket privado `brand-assets` para `logo.png` y `signature.png`.
- La configuración de marca guarda las rutas relativas (`logo.png`, `signature.png`).
- El snapshot copia esas rutas al confirmar.
- Si el snapshot no tiene rutas (contratos previos a Feature 005), la función usa las rutas actuales de `brand_settings` para no bloquear documentos históricos.
- Si después de ese fallback falta logo, firma, nombre comercial, teléfono o WhatsApp, la función responde `contract_pdf_brand_missing` y no genera el PDF.
- Los placeholders de `assets/brand/` se suben al bucket como datos de desarrollo; los archivos oficiales los reemplazan sin cambios de código.

### 4.4 Edge Function

- Ruta versionada: `supabase/functions/generate-contract-pdf/index.ts`.
- Verifica el JWT del usuario con `auth.getUser()` y exige que `owner_id` coincida con `auth.uid()`.
- Usa `SUPABASE_SERVICE_ROLE_KEY` solo dentro de la función para leer marca, subir el PDF y escribir `contract_documents`.
- Usa `pdf-lib` con fuentes estándar y embebe logo/firma como PNG.
- Estructura del documento: encabezado con logo y número, datos del cliente y evento, descripción, importes, notas visibles, condiciones numeradas, firmas y pie de marca con contacto/redes.
- El PDF se almacena en `contract-documents/<contract_id>/v<template_version>/contrato-<numero>.pdf`, ruta compatible con la política de Storage existente.
- La función devuelve `document`, `signedUrl` y `expiresAt`; la signed URL dura 15 minutos.
- Si dos solicitudes compiten, el índice único `(contract_id, template_version)` decide; la perdedora relee el documento existente.

### 4.5 App

- El detalle muestra la sección **Documento** solo cuando el contrato tiene `confirmed_at`.
- Sin documento: botón **Generar PDF**.
- Con documento: fecha de generación, versión de plantilla, **Abrir / descargar PDF** y **Compartir por WhatsApp**.
- **Abrir / descargar** usa la signed URL en el navegador del dispositivo.
- **Compartir** descarga el PDF a la caché con `expo-file-system` y abre la hoja nativa con `expo-sharing`; WhatsApp aparece como destino cuando está instalado.
- Si la generación falla, se muestra el mensaje de producto y se permite reintentar.
- Las consultas de documentos se invalidan junto con el resto de consultas del contrato.

### 4.6 Errores

| Código                        | Mensaje de producto                                                        |
| ----------------------------- | -------------------------------------------------------------------------- |
| `unauthorized`                | Inicia sesión nuevamente para generar el documento.                        |
| `contract_not_found`          | El contrato ya no existe.                                                   |
| `contract_pdf_not_confirmed`  | Confirma el contrato antes de generar el PDF.                               |
| `contract_pdf_brand_missing`  | Completa logo, firma y datos de contacto de marca antes de generar el PDF. |
| `contract_pdf_generation_failed` | No pudimos generar el PDF. Inténtalo de nuevo.                          |
| `contract_pdf_storage_failed` | No pudimos guardar el PDF. Inténtalo de nuevo.                               |

## 5. Historias de usuario

1. Como responsable, quiero generar el PDF de un contrato confirmado desde el detalle.
2. Como responsable, quiero ver si el documento ya fue generado y volver a abrirlo sin crear duplicados.
3. Como responsable, quiero descargar el PDF para imprimirlo.
4. Como responsable, quiero compartir el PDF por WhatsApp desde el teléfono.
5. Como responsable, quiero un mensaje claro si faltan datos de marca o el contrato no está confirmado.
6. Como desarrollador, quiero que la generación viva en una Edge Function y que el cliente nunca reciba `service_role`.

## 6. Contratos de datos

### 6.1 Edge Function

Solicitud:

```json
{ "contractId": "uuid" }
```

Respuesta correcta:

```json
{
  "document": {
    "id": "uuid",
    "contract_id": "uuid",
    "storage_path": "uuid/v1/contrato-00001.pdf",
    "sha256": "64 hex chars",
    "template_version": 1,
    "generated_at": "2026-11-10T...",
    "created_at": "2026-11-10T...",
    "updated_at": "2026-11-10T..."
  },
  "signedUrl": "https://...",
  "expiresAt": "2026-11-10T..."
}
```

Error:

```json
{ "error": "contract_pdf_brand_missing", "message": "..." }
```

### 6.2 Base de datos

- `contract_documents` sigue siendo la fuente de verdad de los documentos emitidos.
- `authenticated` conserva solo `select`; la escritura la hace la Edge Function con `service_role`.
- `brand-assets` es privado y no expone políticas a `authenticated`; solo `service_role` lo lee.
- `template_snapshot.financials` se agrega desde la migración de esta feature.

## 7. Archivos

```text
supabase/
  functions/
    generate-contract-pdf/
      index.ts
  migrations/
    20261103001000_pdf_document_generation.sql
  tests/
    007_contract_documents.test.sql
features/contracts/
  contract-document-schemas.ts
  contract-document-service.ts
  components/contract-document-section.tsx
  use-contract-queries.ts                    # documentos y mutación de generación
  contract-errors.ts                         # mensajes de la Edge Function
app/contracts/[id]/index.tsx                 # sección Documento
assets/brand/README.md                       # bucket e instrucciones de carga
context/
  feature-specs/005-pdf-edge-function.md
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
npm run db:test:remote
npx supabase functions deploy generate-contract-pdf --use-api
```

- `typecheck` valida el servicio, hooks, respuesta de la función y la UI.
- `lint` no debe reportar errores nuevos.
- `export:android` confirma que `expo-file-system` y `expo-sharing` resuelven en el bundle.
- Las pruebas pgTAP validan bucket, snapshot financiero y permisos de documentos.

### 8.2 Manual en Android

Completado: generación, apertura/descarga y compartición por WhatsApp verificadas en dispositivo.

1. Abrir un contrato en `pending_signature`.
2. Tocar **Generar PDF** y esperar la confirmación.
3. Verificar que aparece la fecha de generación y que **Abrir / descargar** abre el PDF.
4. Tocar **Compartir por WhatsApp** y comprobar que la hoja nativa permite enviar el archivo.
5. Volver a generar: no se crea un segundo registro y la URL sigue funcionando.
6. Probar un contrato en `draft`: la sección no aparece.
7. Simular fallo de red y verificar el mensaje con reintento.

## 9. Criterios de aceptación

1. La Edge Function genera un PDF desde `template_snapshot` y no usa datos mutables del cliente/evento.
2. El PDF contiene número, cliente, evento, descripción, importes, condiciones, firmas y bloque de marca.
3. La generación exige sesión del propietario y un contrato confirmado.
4. Un contrato/versión solo produce un registro y un archivo.
5. `contract_documents` guarda `sha256`, `storage_path`, `template_version` y `generated_at`.
6. La app permite generar, abrir y compartir el PDF.
7. Los errores de marca o estado se muestran en español.
8. `typecheck`, `lint`, `export:android`, migraciones y pgTAP pasan.
9. `progress-tracker.md` queda actualizado.

## 10. Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| `pdf-lib` no resuelve en el runtime Deno | Importar con `npm:pdf-lib@1.17.1` y desplegar con `--use-api`; validar la función. |
| Documento duplicado por reintentos | Índice único por contrato/versión y relectura tras conflicto. |
| Logo o firma ausentes en snapshots viejos | Fallback a `brand_settings` actual; error explícito si tampoco existe. |
| Signed URL filtrada en logs | No registrar URLs firmadas ni PII; duración de 15 minutos. |
| PDF con acentos rotos | Usar fuentes estándar WinAnsi (`Times-Roman`, `Helvetica-Bold`). |
| Escritura directa de metadatos desde el cliente | Sin grants de `insert`/`update` para `authenticated`; solo `service_role`. |
| Función desplegada sin JWT | Desplegar con verificación de JWT activa y validar `auth.getUser()`. |

## 11. Checklist de implementación

- [x] Crear la migración `01000` con `brand-assets` y `build_contract_snapshot` financiero.
- [x] Subir los placeholders de logo y firma al bucket y actualizar `brand_settings`.
- [x] Implementar la Edge Function y desplegarla.
- [x] Crear schema, tipos y servicio de documentos.
- [x] Agregar hooks de consulta y generación.
- [x] Implementar la sección Documento en el detalle.
- [x] Agregar `expo-sharing` y usar `expo-file-system`.
- [x] Agregar pruebas pgTAP de documentos y snapshot.
- [x] Actualizar documentación y `progress-tracker.md`.
- [x] Ejecutar typecheck, lint, export, migraciones y pruebas.

## 12. Siguiente feature

Feature 006: plantillas versionadas editables desde Ajustes y catálogo de paquetes administrable, manteniendo la inmutabilidad de las versiones emitidas.
