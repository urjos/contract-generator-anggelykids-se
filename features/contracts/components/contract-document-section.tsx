import { useState } from 'react';
import { Alert, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { ErrorBanner } from '@/components/ui/error-banner';
import { PrimaryButton } from '@/components/ui/primary-button';
import { SectionCard } from '@/components/ui/section-card';
import { formatDateTime } from '@/lib/format';

import { toContractOperationError } from '../contract-errors';
import {
  openContractPdf,
  shareContractPdf,
} from '../contract-document-service';
import {
  useContractDocuments,
  useGenerateContractPdf,
} from '../use-contract-queries';

type ContractDocumentSectionProps = {
  contractId: string;
  contractNumber: number | null;
  className?: string;
};

type DocumentAction = 'generate' | 'open' | 'share' | null;

function documentFileName(contractNumber: number | null): string {
  if (!contractNumber) {
    return 'contrato.pdf';
  }
  return `contrato-${String(contractNumber).padStart(5, '0')}.pdf`;
}

export function ContractDocumentSection({
  contractId,
  contractNumber,
  className,
}: ContractDocumentSectionProps) {
  const documentsQuery = useContractDocuments(contractId);
  const generateMutation = useGenerateContractPdf();
  const [action, setAction] = useState<DocumentAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const document = documentsQuery.data?.[0];
  const busy = action !== null || generateMutation.isPending;
  const fileName = documentFileName(contractNumber);

  async function runAction(
    kind: Exclude<DocumentAction, null>,
    task: () => Promise<void>,
  ) {
    setAction(kind);
    setActionError(null);
    try {
      await task();
    } catch (error) {
      setActionError(toContractOperationError(error).message);
    } finally {
      setAction(null);
    }
  }

  async function generateAndContinue(
    next: (signedUrl: string) => Promise<void>,
  ) {
    const result = await generateMutation.mutateAsync(contractId);
    await next(result.signedUrl);
  }

  function handleGenerate() {
    void runAction('generate', async () => {
      await generateMutation.mutateAsync(contractId);
      Alert.alert('PDF generado', 'El documento quedó listo para compartir.');
    });
  }

  function handleOpen() {
    void runAction('open', async () => {
      await generateAndContinue(async (signedUrl) => {
        await openContractPdf(signedUrl);
      });
    });
  }

  function handleShare() {
    void runAction('share', async () => {
      await generateAndContinue(async (signedUrl) => {
        await shareContractPdf({ signedUrl, fileName });
      });
    });
  }

  return (
    <SectionCard className={className} title="Documento">
      {documentsQuery.isError ? (
        <View className="gap-3">
          <ErrorBanner message={documentsQuery.error.message} />
          <PrimaryButton
            label="Reintentar"
            variant="secondary"
            onPress={() => {
              void documentsQuery.refetch();
            }}
          />
        </View>
      ) : (
        <View className="gap-3">
          <AppText className="text-body text-ink-muted">
            {documentsQuery.isPending
              ? 'Buscando el documento del contrato...'
              : document
                ? `Generado el ${formatDateTime(document.generated_at)} · Plantilla v${document.template_version}`
                : 'Aún no se generó el PDF de este contrato.'}
          </AppText>

          {actionError ? <ErrorBanner message={actionError} /> : null}

          {!document ? (
            <PrimaryButton
              label="Generar PDF"
              loading={action === 'generate'}
              disabled={busy}
              onPress={handleGenerate}
            />
          ) : (
            <>
              <PrimaryButton
                label="Abrir / descargar PDF"
                loading={action === 'open'}
                disabled={busy}
                onPress={handleOpen}
              />
              <PrimaryButton
                label="Compartir por WhatsApp"
                variant="secondary"
                loading={action === 'share'}
                disabled={busy}
                onPress={handleShare}
              />
            </>
          )}
        </View>
      )}
    </SectionCard>
  );
}
