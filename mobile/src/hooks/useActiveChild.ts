import { useChildren } from '@/hooks/useChildren';
import { useChildStore } from '@/store/child-store';

/** The child currently practising, or undefined while loading / before one is picked. */
export function useActiveChild() {
  const childrenQuery = useChildren();
  const activeChildId = useChildStore((state) => state.activeChildId);
  return childrenQuery.data?.find((child) => child.id === activeChildId);
}
