import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  request, type CreateProjectInput, type EmoticonItem, type ProjectDetail, type ProjectSummary, type UpdateItemInput, type UpdateProjectInput,
} from '@/shared/api';

const keys = { all: ['projects'] as const, list: ['projects', 'list'] as const, detail: (id: string) => ['projects', 'detail', id] as const };

export const useProjects = () => useQuery({ queryKey: keys.list, queryFn: () => request<ProjectSummary[]>('/projects') });
export const useProject = (id: string) => useQuery({ queryKey: keys.detail(id), queryFn: () => request<ProjectDetail>(`/projects/${id}`) });

export function useCreateProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (json: CreateProjectInput) => request<ProjectDetail>('/projects', { method: 'POST', json }),
    onSuccess: (project) => {
      client.setQueryData(keys.detail(project.id), project);
      return client.invalidateQueries({ queryKey: keys.list });
    },
  });
}

export function useDeleteProject() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request(`/projects/${id}`, { method: 'DELETE' }),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.list }),
  });
}

/** 화면을 먼저 바꾸고 저장한다. 같은 프로젝트의 저장은 순서대로 보낸다. */
function useProjectEdit<T>(projectId: string, send: (input: T) => Promise<unknown>, patch: (project: ProjectDetail, input: T) => ProjectDetail) {
  const client = useQueryClient();
  const key = keys.detail(projectId);
  return useMutation({
    scope: { id: `project:${projectId}` },
    mutationFn: send,
    onMutate: async (input: T) => {
      // 취소를 기다리기 전에 캐시부터 바꿔야 화면 이동 직후에도 최신 그림이 보인다.
      const cancelled = client.cancelQueries({ queryKey: key });
      client.setQueryData<ProjectDetail>(key, (p) => p && patch(p, input));
      await cancelled;
    },
    onError: () => client.invalidateQueries({ queryKey: key }),
    onSettled: () => client.invalidateQueries({ queryKey: keys.list }),
  });
}

export const useUpdateProject = (id: string) => useProjectEdit<UpdateProjectInput>(
  id, (json) => request(`/projects/${id}`, { method: 'PATCH', json }), (p, input) => ({ ...p, ...input }));

export const useReorderItems = (id: string) => useProjectEdit<string[]>(
  id, (ids) => request(`/projects/${id}/order`, { method: 'PUT', json: { ids } }),
  (p, ids) => ({ ...p, items: ids.map((itemId, position) => ({ ...p.items.find((i) => i.id === itemId)!, position })) }));

export type ItemPatch = UpdateItemInput & { id: string };
export const useUpdateItem = (projectId: string) => useProjectEdit<ItemPatch>(
  projectId, ({ id, ...json }) => request<EmoticonItem>(`/items/${id}`, { method: 'PATCH', json }),
  (p, { id, ...patch }) => ({ ...p, items: p.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
