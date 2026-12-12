import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'npm:pdf-lib@1.17.1';

const DOCUMENTS_BUCKET = 'contract-documents';
const BRAND_BUCKET = 'brand-assets';
const SIGNED_URL_TTL_SECONDS = 900;

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FOOTER_HEIGHT = 54;

const COLOR_INK = rgb(45 / 255, 27 / 255, 42 / 255);
const COLOR_MUTED = rgb(112 / 255, 93 / 255, 106 / 255);
const COLOR_BRAND = rgb(199 / 255, 54 / 255, 87 / 255);
const COLOR_BORDER = rgb(233 / 255, 216 / 255, 224 / 255);
const COLOR_SURFACE = rgb(255 / 255, 240 / 255, 235 / 255);
const COLOR_WHITE = rgb(1, 1, 1);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type SocialLinks = Record<string, string>;

type Snapshot = {
  schema_version?: number;
  generated_at?: string;
  template: {
    id: string;
    version: number;
    conditions: string[];
  };
  brand: {
    business_name?: string | null;
    phone?: string | null;
    whatsapp?: string | null;
    social_links?: SocialLinks | null;
    logo_storage_path?: string | null;
    signature_storage_path?: string | null;
  };
  contract: {
    description?: string | null;
    total_amount_cents?: number | null;
    mobility_amount_cents?: number | null;
    client_visible_notes?: string | null;
  };
  financials?: {
    paid_amount_cents?: number | null;
    balance_cents?: number | null;
  } | null;
  client: {
    full_name?: string | null;
    phone_e164?: string | null;
  };
  event: {
    event_type?: string | null;
    starts_at?: string | null;
    venue_name?: string | null;
    venue_address?: string | null;
    district?: string | null;
    city?: string | null;
    guest_count?: number | null;
  };
};

type Brand = {
  business_name: string;
  phone: string;
  whatsapp: string;
  social_links: SocialLinks;
  logo_storage_path: string;
  signature_storage_path: string;
};

type ContractRow = {
  id: string;
  owner_id: string;
  status: string;
  contract_number: number | null;
  confirmed_at: string | null;
  signed_at: string | null;
  signed_by_name: string | null;
  template_snapshot: unknown;
};

type DocumentRow = {
  id: string;
  contract_id: string;
  owner_id: string;
  storage_path: string;
  sha256: string;
  template_version: number;
  generated_at: string;
  created_at: string;
  updated_at: string;
};

type ErrorCode =
  | 'unauthorized'
  | 'invalid_input'
  | 'contract_not_found'
  | 'contract_pdf_not_confirmed'
  | 'contract_pdf_brand_missing'
  | 'contract_pdf_generation_failed'
  | 'contract_pdf_storage_failed';

class FunctionError extends Error {
  readonly status: number;
  readonly code: ErrorCode;

  constructor(status: number, code: ErrorCode, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function errorResponse(error: unknown): Response {
  if (error instanceof FunctionError) {
    return json({ error: error.code, message: error.message }, error.status);
  }

  console.error('generate-contract-pdf failed', error);
  return json(
    {
      error: 'contract_pdf_generation_failed',
      message: 'No se pudo generar el documento.',
    },
    500,
  );
}

function readEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === 'string');
}

function asSocialLinks(value: unknown): SocialLinks {
  if (!isRecord(value)) {
    return {};
  }
  const links: SocialLinks = {};
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string' && item.trim().length > 0) {
      links[key] = item;
    }
  }
  return links;
}

function parseSnapshot(value: unknown): Snapshot {
  if (!isRecord(value)) {
    throw new FunctionError(
      409,
      'contract_pdf_not_confirmed',
      'El contrato no tiene una versión confirmada.',
    );
  }

  const template = isRecord(value.template) ? value.template : {};
  const brand = isRecord(value.brand) ? value.brand : {};
  const contract = isRecord(value.contract) ? value.contract : {};
  const client = isRecord(value.client) ? value.client : {};
  const event = isRecord(value.event) ? value.event : {};
  const financials = isRecord(value.financials) ? value.financials : null;
  const version = asNumber(template.version);

  if (!version || version <= 0) {
    throw new FunctionError(
      409,
      'contract_pdf_not_confirmed',
      'El contrato no tiene una versión de plantilla válida.',
    );
  }

  return {
    schema_version: asNumber(value.schema_version) ?? undefined,
    generated_at: asString(value.generated_at) ?? undefined,
    template: {
      id: asString(template.id) ?? '',
      version,
      conditions: asStringArray(template.conditions),
    },
    brand: {
      business_name: asString(brand.business_name),
      phone: asString(brand.phone),
      whatsapp: asString(brand.whatsapp),
      social_links: asSocialLinks(brand.social_links),
      logo_storage_path: asString(brand.logo_storage_path),
      signature_storage_path: asString(brand.signature_storage_path),
    },
    contract: {
      description: asString(contract.description),
      total_amount_cents: asNumber(contract.total_amount_cents),
      mobility_amount_cents: asNumber(contract.mobility_amount_cents),
      client_visible_notes: asString(contract.client_visible_notes),
    },
    financials: financials
      ? {
          paid_amount_cents: asNumber(financials.paid_amount_cents),
          balance_cents: asNumber(financials.balance_cents),
        }
      : null,
    client: {
      full_name: asString(client.full_name),
      phone_e164: asString(client.phone_e164),
    },
    event: {
      event_type: asString(event.event_type),
      starts_at: asString(event.starts_at),
      venue_name: asString(event.venue_name),
      venue_address: asString(event.venue_address),
      district: asString(event.district),
      city: asString(event.city),
      guest_count: asNumber(event.guest_count),
    },
  };
}

function requireBrand(snapshot: Snapshot, current: Record<string, unknown> | null): Brand {
  const businessName =
    snapshot.brand.business_name ?? asString(current?.business_name);
  const phone = snapshot.brand.phone ?? asString(current?.phone);
  const whatsapp = snapshot.brand.whatsapp ?? asString(current?.whatsapp);
  const socialLinks =
    Object.keys(snapshot.brand.social_links ?? {}).length > 0
      ? snapshot.brand.social_links ?? {}
      : asSocialLinks(current?.social_links);
  const logoPath =
    snapshot.brand.logo_storage_path ??
    asString(current?.logo_storage_path);
  const signaturePath =
    snapshot.brand.signature_storage_path ??
    asString(current?.signature_storage_path);

  if (!businessName || !phone || !whatsapp || !logoPath || !signaturePath) {
    throw new FunctionError(
      422,
      'contract_pdf_brand_missing',
      'Faltan logo, firma o datos de contacto de la marca.',
    );
  }

  return {
    business_name: businessName,
    phone,
    whatsapp,
    social_links: socialLinks,
    logo_storage_path: logoPath,
    signature_storage_path: signaturePath,
  };
}

function formatMoney(cents: number): string {
  return new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: 2,
  }).format(cents / 100);
}

function formatLongDate(value: string | null): string {
  if (!value) {
    return 'Sin fecha';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Sin fecha';
  }
  const formatted = new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatTime(value: string | null): string {
  if (!value) {
    return 'Sin hora';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Sin hora';
  }
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function formatDateTime(value: string | null): string {
  if (!value) {
    return '';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat('es-PE', {
    timeZone: 'America/Lima',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatContractNumber(value: number | null): string {
  if (!value) {
    return 'Sin número';
  }
  return `N° ${String(value).padStart(5, '0')}`;
}

function eventTypeLabel(value: string | null): string {
  switch (value) {
    case 'children_show':
      return 'Show infantil';
    case 'private_show':
      return 'Show privado';
    case 'hora_loca':
      return 'Hora loca';
    case 'other':
      return 'Otro';
    default:
      return 'Evento';
  }
}

function locationLabel(snapshot: Snapshot): string {
  const parts = [snapshot.event.district, snapshot.event.city].filter(
    (item): item is string => Boolean(item),
  );
  return parts.length > 0 ? parts.join(', ') : 'No indicado';
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }

    let current = '';
    for (const word of words) {
      const candidate = current.length > 0 ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current.length > 0) {
        lines.push(current);
        current = '';
      }

      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word;
        continue;
      }

      let fragment = '';
      for (const char of word) {
        const next = fragment + char;
        if (font.widthOfTextAtSize(next, size) > maxWidth) {
          lines.push(fragment);
          fragment = char;
        } else {
          fragment = next;
        }
      }
      current = fragment;
    }

    if (current.length > 0) {
      lines.push(current);
    }
  }

  return lines;
}

class ContractPdf {
  readonly doc: PDFDocument;
  readonly regular: PDFFont;
  readonly bold: PDFFont;
  readonly italic: PDFFont;
  readonly logo: PDFImage;
  readonly signature: PDFImage;
  page: PDFPage;
  y: number;

  private constructor(
    doc: PDFDocument,
    regular: PDFFont,
    bold: PDFFont,
    italic: PDFFont,
    logo: PDFImage,
    signature: PDFImage,
  ) {
    this.doc = doc;
    this.regular = regular;
    this.bold = bold;
    this.italic = italic;
    this.logo = logo;
    this.signature = signature;
    this.page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.y = PAGE_HEIGHT - MARGIN;
  }

  static async create(
    logoBytes: Uint8Array,
    signatureBytes: Uint8Array,
  ): Promise<ContractPdf> {
    const doc = await PDFDocument.create();
    const regular = await doc.embedFont(StandardFonts.TimesRoman);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);
    const logo = await doc.embedPng(logoBytes);
    const signature = await doc.embedPng(signatureBytes);
    return new ContractPdf(doc, regular, bold, italic, logo, signature);
  }

  private ensureSpace(height: number): void {
    if (this.y - height < MARGIN + FOOTER_HEIGHT) {
      this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      this.y = PAGE_HEIGHT - MARGIN;
    }
  }

  drawHeader(contractNumber: string, businessName: string): void {
    const logoRatio = this.logo.width / this.logo.height;
    const logoHeight = Math.min(64, 180 / logoRatio);
    const logoWidth = logoHeight * logoRatio;
    this.page.drawImage(this.logo, {
      x: MARGIN,
      y: this.y - logoHeight,
      width: logoWidth,
      height: logoHeight,
    });

    this.page.drawText('CONTRATO DE SERVICIO', {
      x: PAGE_WIDTH - MARGIN - 190,
      y: this.y - 18,
      size: 16,
      font: this.bold,
      color: COLOR_BRAND,
      maxWidth: 190,
    });
    this.page.drawText(contractNumber, {
      x: PAGE_WIDTH - MARGIN - 190,
      y: this.y - 40,
      size: 13,
      font: this.bold,
      color: COLOR_INK,
    });
    this.page.drawText(businessName, {
      x: PAGE_WIDTH - MARGIN - 190,
      y: this.y - 56,
      size: 8.5,
      font: this.regular,
      color: COLOR_MUTED,
      maxWidth: 190,
    });

    this.y -= Math.max(logoHeight, 64) + 18;
    this.page.drawRectangle({
      x: MARGIN,
      y: this.y,
      width: CONTENT_WIDTH,
      height: 2,
      color: COLOR_BRAND,
    });
    this.y -= 22;
  }

  sectionTitle(title: string): void {
    this.ensureSpace(34);
    this.page.drawText(title, {
      x: MARGIN,
      y: this.y,
      size: 10.5,
      font: this.bold,
      color: COLOR_BRAND,
    });
    this.y -= 6;
    this.page.drawRectangle({
      x: MARGIN,
      y: this.y,
      width: CONTENT_WIDTH,
      height: 0.8,
      color: COLOR_BORDER,
    });
    this.y -= 14;
  }

  paragraph(
    text: string,
    options: {
      size?: number;
      font?: PDFFont;
      color?: ReturnType<typeof rgb>;
      lineHeight?: number;
      top?: number;
    } = {},
  ): void {
    const size = options.size ?? 10.5;
    const font = options.font ?? this.regular;
    const color = options.color ?? COLOR_INK;
    const lineHeight = options.lineHeight ?? size * 1.45;
    const lines = wrapText(text, font, size, CONTENT_WIDTH);

    if (options.top) {
      this.y -= options.top;
    }

    for (const line of lines) {
      this.ensureSpace(lineHeight);
      if (line.length > 0) {
        this.page.drawText(line, {
          x: MARGIN,
          y: this.y,
          size,
          font,
          color,
        });
      }
      this.y -= lineHeight;
    }
  }

  row(label: string, value: string): void {
    const lineHeight = 15;
    this.ensureSpace(lineHeight);
    this.page.drawText(label, {
      x: MARGIN,
      y: this.y,
      size: 9,
      font: this.bold,
      color: COLOR_MUTED,
    });
    const lines = wrapText(value, this.regular, 10, CONTENT_WIDTH - 150);
    const firstLine = lines[0] ?? '';
    this.page.drawText(firstLine, {
      x: MARGIN + 150,
      y: this.y,
      size: 10,
      font: this.regular,
      color: COLOR_INK,
      maxWidth: CONTENT_WIDTH - 150,
    });
    this.y -= lineHeight;

    for (const extra of lines.slice(1)) {
      this.ensureSpace(14);
      this.page.drawText(extra, {
        x: MARGIN + 150,
        y: this.y,
        size: 10,
        font: this.regular,
        color: COLOR_INK,
        maxWidth: CONTENT_WIDTH - 150,
      });
      this.y -= 14;
    }
  }

  financialBox(rows: Array<[string, string]>): void {
    const boxHeight = rows.length * 22 + 24;
    this.ensureSpace(boxHeight + 12);
    this.page.drawRectangle({
      x: MARGIN,
      y: this.y - boxHeight + 12,
      width: CONTENT_WIDTH,
      height: boxHeight,
      color: COLOR_SURFACE,
    });

    let cursor = this.y - 8;
    for (const [label, value] of rows) {
      this.page.drawText(label, {
        x: MARGIN + 14,
        y: cursor,
        size: 9.5,
        font: this.bold,
        color: COLOR_MUTED,
      });
      const valueWidth = this.bold.widthOfTextAtSize(value, 11);
      this.page.drawText(value, {
        x: MARGIN + CONTENT_WIDTH - 14 - valueWidth,
        y: cursor,
        size: 11,
        font: this.bold,
        color: COLOR_INK,
      });
      cursor -= 22;
    }

    this.y -= boxHeight + 14;
  }

  numberedConditions(conditions: string[]): void {
    conditions.forEach((condition, index) => {
      const lines = wrapText(
        `${index + 1}. ${condition}`,
        this.regular,
        10,
        CONTENT_WIDTH,
      );
      this.ensureSpace(lines.length * 14 + 4);
      for (const line of lines) {
        this.page.drawText(line, {
          x: MARGIN,
          y: this.y,
          size: 10,
          font: this.regular,
          color: COLOR_INK,
        });
        this.y -= 14;
      }
      this.y -= 4;
    });
  }

  signatures(
    brand: Brand,
    signedByName: string | null,
    signedAt: string | null,
  ): void {
    const boxHeight = 128;
    this.ensureSpace(boxHeight + 26);
    this.y -= 10;
    const half = (CONTENT_WIDTH - 24) / 2;
    const leftX = MARGIN;
    const rightX = MARGIN + half + 24;
    const top = this.y;

    for (const x of [leftX, rightX]) {
      this.page.drawRectangle({
        x,
        y: top - boxHeight,
        width: half,
        height: boxHeight,
        borderColor: COLOR_BORDER,
        borderWidth: 1,
        color: COLOR_WHITE,
      });
    }

    this.page.drawText('Firma Cliente', {
      x: leftX + 12,
      y: top - 20,
      size: 9.5,
      font: this.bold,
      color: COLOR_MUTED,
    });
    this.page.drawText('Firma Representante', {
      x: rightX + 12,
      y: top - 20,
      size: 9.5,
      font: this.bold,
      color: COLOR_MUTED,
    });

    const signatureRatio = this.signature.width / this.signature.height;
    const signatureHeight = Math.min(50, (half - 24) / signatureRatio);
    const signatureWidth = signatureHeight * signatureRatio;
    this.page.drawImage(this.signature, {
      x: rightX + (half - signatureWidth) / 2,
      y: top - 82,
      width: signatureWidth,
      height: signatureHeight,
    });

    this.page.drawRectangle({
      x: leftX + 12,
      y: top - 76,
      width: half - 24,
      height: 0.8,
      color: COLOR_BORDER,
    });
    this.page.drawRectangle({
      x: rightX + 12,
      y: top - 76,
      width: half - 24,
      height: 0.8,
      color: COLOR_BORDER,
    });

    if (signedByName) {
      this.page.drawText(signedByName, {
        x: leftX + 12,
        y: top - 92,
        size: 9.5,
        font: this.regular,
        color: COLOR_INK,
        maxWidth: half - 24,
      });
    }
    if (signedAt) {
      this.page.drawText(formatDateTime(signedAt), {
        x: leftX + 12,
        y: top - 106,
        size: 8.5,
        font: this.regular,
        color: COLOR_MUTED,
      });
    }

    this.page.drawText(brand.business_name, {
      x: rightX + 12,
      y: top - 92,
      size: 9.5,
      font: this.regular,
      color: COLOR_INK,
      maxWidth: half - 24,
    });

    this.y = top - boxHeight - 16;
  }

  drawFooters(brand: Brand, contractNumber: string): void {
    const pages = this.doc.getPages();
    pages.forEach((page, index) => {
      const y = MARGIN - 6;
      page.drawRectangle({
        x: MARGIN,
        y: y + 32,
        width: CONTENT_WIDTH,
        height: 0.8,
        color: COLOR_BORDER,
      });
      page.drawText(`${brand.business_name} · ${contractNumber}`, {
        x: MARGIN,
        y,
        size: 7.5,
        font: this.regular,
        color: COLOR_MUTED,
      });

      const contact = [
        brand.phone ? `Tel. ${brand.phone}` : null,
        brand.whatsapp ? `WhatsApp ${brand.whatsapp}` : null,
      ]
        .filter((item): item is string => Boolean(item))
        .join(' · ');
      if (contact) {
        page.drawText(contact, {
          x: MARGIN,
          y: y + 10,
          size: 7.5,
          font: this.regular,
          color: COLOR_MUTED,
        });
      }

      const socials = Object.entries(brand.social_links)
        .map(([network, url]) => `${network}: ${url}`)
        .join(' · ');
      if (socials) {
        const lines = wrapText(socials, this.regular, 7, CONTENT_WIDTH - 80);
        page.drawText(lines[0] ?? '', {
          x: MARGIN,
          y: y + 20,
          size: 7,
          font: this.regular,
          color: COLOR_MUTED,
          maxWidth: CONTENT_WIDTH - 80,
        });
      }

      page.drawText(`Página ${index + 1} de ${pages.length}`, {
        x: PAGE_WIDTH - MARGIN - 52,
        y,
        size: 7.5,
        font: this.regular,
        color: COLOR_MUTED,
      });
    });
  }

  async save(): Promise<Uint8Array> {
    return this.doc.save();
  }
}

async function downloadAsset(
  service: SupabaseClient,
  path: string,
): Promise<Uint8Array> {
  const { data, error } = await service.storage
    .from(BRAND_BUCKET)
    .download(path);

  if (error || !data) {
    throw new FunctionError(
      422,
      'contract_pdf_brand_missing',
      'No se encontró el logo o la firma de la marca.',
    );
  }

  return new Uint8Array(await data.arrayBuffer());
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function fetchDocument(
  service: SupabaseClient,
  contractId: string,
  templateVersion: number,
): Promise<DocumentRow | null> {
  const { data, error } = await service
    .from('contract_documents')
    .select('*')
    .eq('contract_id', contractId)
    .eq('template_version', templateVersion)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return (data as DocumentRow | null) ?? null;
}

async function signedUrlFor(
  service: SupabaseClient,
  path: string,
): Promise<string> {
  const { data, error } = await service.storage
    .from(DOCUMENTS_BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);

  if (error || !data) {
    throw new FunctionError(
      500,
      'contract_pdf_storage_failed',
      'No se pudo preparar la descarga del documento.',
    );
  }

  return data.signedUrl;
}

async function buildPdf(
  contract: ContractRow,
  snapshot: Snapshot,
  brand: Brand,
  logoBytes: Uint8Array,
  signatureBytes: Uint8Array,
  service: SupabaseClient,
): Promise<Uint8Array> {
  const pdf = await ContractPdf.create(logoBytes, signatureBytes);
  const contractNumber = formatContractNumber(contract.contract_number);

  pdf.drawHeader(contractNumber, brand.business_name);
  pdf.sectionTitle('DATOS DEL CONTRATO');
  pdf.row('Cliente', snapshot.client.full_name ?? 'Sin nombre');
  pdf.row('Celular', snapshot.client.phone_e164 ?? 'Sin teléfono');
  pdf.row('Tipo de evento', eventTypeLabel(snapshot.event.event_type));
  pdf.row(
    'Asistentes',
    snapshot.event.guest_count ? String(snapshot.event.guest_count) : 'No indicado',
  );
  pdf.row('Día de presentación', formatLongDate(snapshot.event.starts_at));
  pdf.row('Hora', formatTime(snapshot.event.starts_at));
  pdf.row('Local', snapshot.event.venue_name ?? 'No indicado');
  pdf.row('Distrito / ciudad', locationLabel(snapshot));
  pdf.row('Dirección', snapshot.event.venue_address ?? 'No indicada');

  pdf.sectionTitle('SERVICIO CONTRATADO');
  pdf.paragraph(snapshot.contract.description ?? 'Sin descripción');

  const total = snapshot.contract.total_amount_cents ?? 0;
  const mobility = snapshot.contract.mobility_amount_cents ?? 0;
  let paid = snapshot.financials?.paid_amount_cents ?? null;
  let balance = snapshot.financials?.balance_cents ?? null;

  if (paid === null || balance === null) {
    const { data, error } = await service
      .from('contract_payments')
      .select('amount_cents')
      .eq('contract_id', contract.id);
    if (error) {
      throw error;
    }
    paid = (data ?? []).reduce(
      (sum: number, payment: { amount_cents: number }) =>
        sum + payment.amount_cents,
      0,
    );
    balance = total - paid;
  }

  const financialRows: Array<[string, string]> = [
    [
      mobility > 0 ? 'Total acordado (incluye movilidad)' : 'Monto acordado',
      formatMoney(total),
    ],
  ];
  if (mobility > 0) {
    financialRows.push(['Movilidad incluida', formatMoney(mobility)]);
  }
  financialRows.push(['A cuenta', formatMoney(paid)]);
  financialRows.push(['Saldo', formatMoney(Math.max(0, balance))]);

  pdf.sectionTitle('CONDICIONES ECONÓMICAS');
  pdf.financialBox(financialRows);

  if (snapshot.contract.client_visible_notes) {
    pdf.sectionTitle('NOTAS ACORDADAS');
    pdf.paragraph(snapshot.contract.client_visible_notes);
  }

  if (snapshot.template.conditions.length > 0) {
    pdf.sectionTitle('CONDICIONES');
    pdf.numberedConditions(snapshot.template.conditions);
  }

  pdf.sectionTitle('FIRMAS');
  pdf.signatures(brand, contract.signed_by_name, contract.signed_at);

  pdf.drawFooters(brand, contractNumber);
  return pdf.save();
}

async function handle(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (request.method !== 'POST') {
    return json({ error: 'invalid_input', message: 'Método no permitido.' }, 405);
  }

  const authorization = request.headers.get('Authorization');
  if (!authorization) {
    throw new FunctionError(
      401,
      'unauthorized',
      'Inicia sesión nuevamente para generar el documento.',
    );
  }

  const supabaseUrl = readEnv('SUPABASE_URL');
  const anonKey =
    Deno.env.get('SUPABASE_ANON_KEY') ??
    Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ??
    '';
  const serviceKey =
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
    Deno.env.get('SUPABASE_SECRET_KEY') ??
    '';

  if (!anonKey || !serviceKey) {
    throw new Error('Supabase keys are not available');
  }

  const body = await request.json().catch(() => null);
  const contractId =
    isRecord(body) && typeof body.contractId === 'string'
      ? body.contractId
      : null;

  if (
    !contractId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      contractId,
    )
  ) {
    throw new FunctionError(400, 'invalid_input', 'El contrato no es válido.');
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const service = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    throw new FunctionError(
      401,
      'unauthorized',
      'Inicia sesión nuevamente para generar el documento.',
    );
  }

  const { data: contractData, error: contractError } = await service
    .from('contracts')
    .select(
      'id, owner_id, status, contract_number, confirmed_at, signed_at, signed_by_name, template_snapshot',
    )
    .eq('id', contractId)
    .maybeSingle();

  if (contractError) {
    throw contractError;
  }
  if (!contractData) {
    throw new FunctionError(404, 'contract_not_found', 'El contrato no existe.');
  }

  const contract = contractData as ContractRow;
  if (contract.owner_id !== userData.user.id) {
    throw new FunctionError(
      403,
      'contract_not_found',
      'El contrato no está disponible.',
    );
  }
  if (!contract.confirmed_at || !contract.template_snapshot) {
    throw new FunctionError(
      409,
      'contract_pdf_not_confirmed',
      'Confirma el contrato antes de generar el PDF.',
    );
  }

  const snapshot = parseSnapshot(contract.template_snapshot);
  const existing = await fetchDocument(
    service,
    contract.id,
    snapshot.template.version,
  );
  if (existing) {
    return json({
      document: existing,
      signedUrl: await signedUrlFor(service, existing.storage_path),
      expiresAt: new Date(
        Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
      ).toISOString(),
    });
  }

  const { data: currentBrand, error: brandError } = await service
    .from('brand_settings')
    .select('*')
    .eq('owner_id', contract.owner_id)
    .maybeSingle();

  if (brandError) {
    throw brandError;
  }

  const brand = requireBrand(
    snapshot,
    (currentBrand as Record<string, unknown> | null) ?? null,
  );
  const logoBytes = await downloadAsset(service, brand.logo_storage_path);
  const signatureBytes = await downloadAsset(
    service,
    brand.signature_storage_path,
  );

  let pdfBytes: Uint8Array;
  try {
    pdfBytes = await buildPdf(
      contract,
      snapshot,
      brand,
      logoBytes,
      signatureBytes,
      service,
    );
  } catch (error) {
    if (error instanceof FunctionError) {
      throw error;
    }
    console.error('pdf layout failed', error);
    throw new FunctionError(
      500,
      'contract_pdf_generation_failed',
      'No se pudo construir el documento.',
    );
  }

  const hash = await sha256Hex(pdfBytes);
  const fileName = `contrato-${String(contract.contract_number ?? 0).padStart(5, '0')}.pdf`;
  const storagePath = `${contract.id}/v${snapshot.template.version}/${fileName}`;

  const { error: uploadError } = await service.storage
    .from(DOCUMENTS_BUCKET)
    .upload(storagePath, pdfBytes, {
      contentType: 'application/pdf',
      upsert: true,
      cacheControl: '3600',
    });

  if (uploadError) {
    console.error('document upload failed', uploadError);
    throw new FunctionError(
      500,
      'contract_pdf_storage_failed',
      'No se pudo guardar el documento.',
    );
  }

  const { data: inserted, error: insertError } = await service
    .from('contract_documents')
    .insert({
      owner_id: contract.owner_id,
      contract_id: contract.id,
      storage_path: storagePath,
      sha256: hash,
      template_version: snapshot.template.version,
    })
    .select('*')
    .single();

  if (insertError) {
    if (insertError.code === '23505') {
      const raced = await fetchDocument(
        service,
        contract.id,
        snapshot.template.version,
      );
      if (raced) {
        return json({
          document: raced,
          signedUrl: await signedUrlFor(service, raced.storage_path),
          expiresAt: new Date(
            Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
          ).toISOString(),
        });
      }
    }
    console.error('document metadata insert failed', insertError);
    throw new FunctionError(
      500,
      'contract_pdf_storage_failed',
      'No se pudo registrar el documento.',
    );
  }

  return json({
    document: inserted,
    signedUrl: await signedUrlFor(service, storagePath),
    expiresAt: new Date(Date.now() + SIGNED_URL_TTL_SECONDS * 1000).toISOString(),
  });
}

Deno.serve(async (request) => {
  try {
    return await handle(request);
  } catch (error) {
    return errorResponse(error);
  }
});
