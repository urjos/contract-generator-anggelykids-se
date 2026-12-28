import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  createContractTemplateVersion,
  listContractTemplates,
} from './template-service';

export const templateKeys = {
  all: ['templates'] as const,
  list: () => [...templateKeys.all, 'list'] as const,
};

export function useContractTemplates() {
  return useQuery({
    queryKey: templateKeys.list(),
    queryFn: listContractTemplates,
    staleTime: 30_000,
  });
}

export function useCreateContractTemplateVersion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createContractTemplateVersion,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: templateKeys.all });
    },
  });
}
