import { useEffect, useState } from "react";

export function useRetryCountdown(retryAt?: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!retryAt) return;
    let timer: ReturnType<typeof setTimeout>;
    function tick(deadline: number) {
      const time = Date.now();
      setNow(time);
      const remaining = deadline - time;
      if (remaining > 0) {
        timer = setTimeout(() => tick(deadline), remaining % 1000 || 1000);
      }
    }
    timer = setTimeout(() => tick(retryAt), 0);
    return () => clearTimeout(timer);
  }, [retryAt]);
  return retryAt ? Math.max(0, Math.ceil((retryAt - now) / 1000)) : 0;
}
