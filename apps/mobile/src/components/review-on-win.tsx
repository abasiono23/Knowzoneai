import { useEffect } from 'react';

import { maybeAskForReview } from '@/lib/review';

/** Renders nothing; asks for a store rating once when mounted at a win moment. Self-rate-limited. */
export function ReviewOnWin() {
  useEffect(() => {
    void maybeAskForReview();
  }, []);
  return null;
}
