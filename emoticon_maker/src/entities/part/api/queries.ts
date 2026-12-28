import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request, type CreatePartInput, type Part } from '@/shared/api';

const key = ['parts'];
export const useParts = () => useQuery({ queryKey: key, queryFn: () => request<Part[]>('/parts') });
export function useCreatePart() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (json: CreatePartInput) => request<Part>('/parts', { method: 'POST', json }),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
}
export function useDeletePart() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`/parts/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
}
