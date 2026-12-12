import type { Tables } from '@/types/database';

export type ContractDocument = Tables<'contract_documents'>;

export type GeneratedContractDocument = {
  document: ContractDocument;
  signedUrl: string;
  expiresAt: string;
};
