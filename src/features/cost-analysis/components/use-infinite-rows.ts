import { useEffect, useRef } from "react";

export function useInfiniteRows({
  loaded,
  hasMore,
  isFetchingMore,
  fetchMore,
}: {
  loaded: number;
  hasMore: boolean;
  isFetchingMore: boolean;
  fetchMore: () => void;
}) {
  const sentinel = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || isFetchingMore) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) fetchMore();
      },
      { rootMargin: "120px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [loaded, hasMore, isFetchingMore, fetchMore]);

  return sentinel;
}
