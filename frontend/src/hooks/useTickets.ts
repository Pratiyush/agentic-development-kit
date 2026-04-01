import useSWR from 'swr';
import { getTickets, getTicket } from '@/lib/api';

export function useTickets() {
  const { data, error, isLoading, mutate } = useSWR(
    'tickets',
    () => getTickets(),
    {
      refreshInterval: 30000,
      revalidateOnFocus: true,
    }
  );

  return {
    tickets: data?.tickets ?? [],
    total: data?.total ?? 0,
    isLoading,
    error,
    refresh: mutate,
  };
}

export function useTicket(key: string | null) {
  const { data, error, isLoading, mutate } = useSWR(
    key ? ['ticket', key] : null,
    () => getTicket(key!),
    { refreshInterval: 30000 }
  );

  return {
    ticket: data,
    isLoading,
    error,
    refresh: mutate,
  };
}
