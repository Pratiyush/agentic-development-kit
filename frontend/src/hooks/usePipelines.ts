import useSWR from 'swr';
import { getPipelines, getPipelineJobs } from '@/lib/api';

export function usePipelines(limit = 20) {
  const { data, error, isLoading, mutate } = useSWR(
    ['pipelines', limit],
    () => getPipelines(limit),
    {
      refreshInterval: 15000, // Refresh every 15s
      revalidateOnFocus: true,
    }
  );

  return {
    pipelines: data?.pipelines ?? [],
    total: data?.total ?? 0,
    isLoading,
    error,
    refresh: mutate,
  };
}

export function usePipelineJobs(pipelineId: number | null) {
  const { data, error, isLoading } = useSWR(
    pipelineId ? ['pipeline-jobs', pipelineId] : null,
    () => getPipelineJobs(pipelineId!),
    { refreshInterval: 10000 }
  );

  return {
    jobs: data?.jobs ?? [],
    isLoading,
    error,
  };
}
