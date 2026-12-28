import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  createServiceCatalogItem,
  listAllServiceCatalog,
  setServiceCatalogItemActive,
  updateServiceCatalogItem,
} from './catalog-service';

export const catalogKeys = {
  all: ['catalog'] as const,
  admin: () => [...catalogKeys.all, 'admin'] as const,
};

function useInvalidateCatalog() {
  const queryClient = useQueryClient();

  return () => {
    void queryClient.invalidateQueries({ queryKey: catalogKeys.all });
  };
}

export function useAllServiceCatalog() {
  return useQuery({
    queryKey: catalogKeys.admin(),
    queryFn: listAllServiceCatalog,
  });
}

export function useCreateServiceCatalogItem() {
  const invalidate = useInvalidateCatalog();

  return useMutation({
    mutationFn: createServiceCatalogItem,
    onSuccess: invalidate,
  });
}

export function useUpdateServiceCatalogItem() {
  const invalidate = useInvalidateCatalog();

  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: Parameters<typeof updateServiceCatalogItem>[1];
    }) => updateServiceCatalogItem(id, input),
    onSuccess: invalidate,
  });
}

export function useSetServiceCatalogItemActive() {
  const invalidate = useInvalidateCatalog();

  return useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      setServiceCatalogItemActive(id, isActive),
    onSuccess: invalidate,
  });
}
