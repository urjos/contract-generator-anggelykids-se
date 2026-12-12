import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Linking } from 'react-native';

import { getSupabase } from '@/lib/supabase';

import {
  ContractOperationError,
  toContractOperationError,
} from './contract-errors';
import {
  contractPdfErrorSchema,
  generatedContractDocumentSchema,
} from './contract-document-schemas';
import type {
  ContractDocument,
  GeneratedContractDocument,
} from './contract-document-types';

async function functionErrorToContractError(error: unknown): Promise<ContractOperationError> {
  if (
    typeof error === 'object' &&
    error !== null &&
    'context' in error &&
    typeof (error as { context?: unknown }).context === 'object'
  ) {
    const context = (error as { context?: Response }).context;
    if (context && typeof context.json === 'function') {
      try {
        const parsed = contractPdfErrorSchema.safeParse(await context.json());
        if (parsed.success) {
          return toContractOperationError({ message: parsed.data.error });
        }
      } catch {
        return toContractOperationError(error);
      }
    }
  }

  return toContractOperationError(error);
}

export async function listContractDocuments(
  contractId: string,
): Promise<ContractDocument[]> {
  const { data, error } = await getSupabase()
    .from('contract_documents')
    .select('*')
    .eq('contract_id', contractId)
    .order('generated_at', { ascending: false });

  if (error) {
    throw toContractOperationError(error);
  }

  return data ?? [];
}

export async function generateContractPdf(
  contractId: string,
): Promise<GeneratedContractDocument> {
  const { data, error } = await getSupabase().functions.invoke(
    'generate-contract-pdf',
    { body: { contractId } },
  );

  if (error) {
    throw await functionErrorToContractError(error);
  }

  const parsed = generatedContractDocumentSchema.safeParse(data);
  if (!parsed.success) {
    throw new ContractOperationError(
      'El servidor devolvió un documento no válido. Inténtalo de nuevo.',
      'contract_pdf_generation_failed',
    );
  }

  return parsed.data;
}

export async function openContractPdf(signedUrl: string): Promise<void> {
  const supported = await Linking.canOpenURL(signedUrl);
  if (!supported) {
    throw new ContractOperationError(
      'No hay una aplicación disponible para abrir el PDF.',
      'contract_pdf_open_unavailable',
    );
  }
  await Linking.openURL(signedUrl);
}

export async function shareContractPdf(input: {
  signedUrl: string;
  fileName: string;
}): Promise<void> {
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new ContractOperationError(
      'Compartir no está disponible en este dispositivo.',
      'contract_pdf_share_unavailable',
    );
  }

  const target = new File(Paths.cache, input.fileName);
  const file = await File.downloadFileAsync(input.signedUrl, target, {
    idempotent: true,
  });

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/pdf',
    dialogTitle: 'Compartir contrato por WhatsApp',
    UTI: 'com.adobe.pdf',
  });
}
