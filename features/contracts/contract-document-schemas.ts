import { z } from 'zod';

export const contractDocumentSchema = z.object({
  id: z.uuid(),
  owner_id: z.uuid(),
  contract_id: z.uuid(),
  storage_path: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  template_version: z.number().int().positive(),
  generated_at: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export const generatedContractDocumentSchema = z.object({
  document: contractDocumentSchema,
  signedUrl: z.url(),
  expiresAt: z.string(),
});

export const contractPdfErrorSchema = z.object({
  error: z.string().min(1),
  message: z.string().optional(),
});
