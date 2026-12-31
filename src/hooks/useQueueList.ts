"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getList } from "@/lib/api";
import { extractErrorCode, getErrorMessage } from "@/lib/errors";
import { getSupabase } from "@/lib/supabase";
import type { QueueList } from "@/lib/types";

export type LiveStatus = "connecting" | "live" | "reconnecting";

export interface UseQueueListResult {
  list: QueueList | null;
  loading: boolean;
  notFound: boolean;
  error: string | null;
  liveStatus: LiveStatus;
  refetch: () => Promise<void>;
}

interface ListSnapshot {
  slug: string;
  list: QueueList | null;
  notFound: boolean;
  error: string | null;
}

const DEBOUNCE_MS = 120;

export function useQueueList(slug: string): UseQueueListResult {
  const [snapshot, setSnapshot] = useState<ListSnapshot>({
    slug: "",
    list: null,
    notFound: false,
    error: null,
  });
  const [liveStatus, setLiveStatus] = useState<LiveStatus>("connecting");

  const requestSeqRef = useRef(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const refetch = useCallback(async () => {
    if (!slug) return;

    const reqId = ++requestSeqRef.current;
    try {
      const data = await getList(slug);
      if (!mountedRef.current || reqId !== requestSeqRef.current) return;
      setSnapshot({ slug, list: data, notFound: false, error: null });
    } catch (err) {
      if (!mountedRef.current || reqId !== requestSeqRef.current) return;
      if (extractErrorCode(err) === "NOT_FOUND") {
        setSnapshot({ slug, list: null, notFound: true, error: null });
      } else {
        setSnapshot((prev) => ({
          slug,
          list: prev.slug === slug ? prev.list : null,
          notFound: false,
          error: getErrorMessage(err),
        }));
      }
    }
  }, [slug]);

  const scheduleRefetch = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      void refetch();
    }, DEBOUNCE_MS);
  }, [refetch]);

  useEffect(() => {
    mountedRef.current = true;
    void refetch();

    let channel: ReturnType<ReturnType<typeof getSupabase>["channel"]> | null =
      null;
    let supabase: ReturnType<typeof getSupabase> | null = null;

    try {
      supabase = getSupabase();
      // Invariant 7: public broadcast channel, message is only a refetch signal.
      channel = supabase
        .channel(`list:${slug}`, { config: { private: false } })
        .on("broadcast", { event: "changed" }, () => {
          scheduleRefetch();
        })
        .subscribe((status) => {
          if (!mountedRef.current) return;
          if (status === "SUBSCRIBED") {
            setLiveStatus("live");
            void refetch();
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            setLiveStatus("reconnecting");
          } else {
            setLiveStatus("connecting");
          }
        });
    } catch {
      // Initial refetch() already captures and surfaces env/config errors asynchronously.
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refetch();
      }
    };

    const handleOnline = () => {
      void refetch();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    return () => {
      mountedRef.current = false;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [slug, refetch, scheduleRefetch]);

  const isCurrent = snapshot.slug === slug;

  return {
    list: isCurrent ? snapshot.list : null,
    loading: !isCurrent,
    notFound: isCurrent ? snapshot.notFound : false,
    error: isCurrent ? snapshot.error : null,
    liveStatus,
    refetch,
  };
}
