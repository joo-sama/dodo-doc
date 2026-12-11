/**
 * Sharing: a single link, nothing else. Each bird has its own link whose
 * preview image reads "I raised a <bird> today in Fledged". Guests must
 * create an account before they can share.
 */
import { useOnline } from '../online/OnlineContext.tsx';
import { useApp } from './AppContext.tsx';
import { useToast } from './components.tsx';
import { navigate } from './router.ts';
import { countsForAviary } from '../engine/aviary.ts';
import { ANIMALS } from '../engine/scoring.ts';

/** Link for a bird (or the general link when there is none). */
export function shareUrl(bird?: string | null): string {
  const base = location.origin;
  return bird && ANIMALS.some((a) => a.id === bird) ? `${base}/s/${bird}/` : `${base}/`;
}

export function useShare() {
  const online = useOnline();
  const { data } = useApp();
  const toast = useToast();
  /** The player's latest bird from a day played on the day. */
  const latestBird = (): string | null => {
    const g = [...data.games].filter(countsForAviary).sort((a, b) => (b.config.date ?? '').localeCompare(a.config.date ?? ''))[0];
    return g?.summary.animal ?? null;
  };
  const share = async (bird?: string | null) => {
    if (online.status !== 'in') {
      toast('Create a free account to share');
      navigate('/account');
      return;
    }
    const url = shareUrl(bird);
    try {
      if (navigator.share) await navigator.share({ url });
      else { await navigator.clipboard.writeText(url); toast('Link copied'); }
    } catch { /* cancelled */ }
  };
  return { share, latestBird };
}
