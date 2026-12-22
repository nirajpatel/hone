import { EspressoLoading } from '../EspressoLoading';
import { MarkTraceLoading } from './MarkTraceLoading';
import { ScaleLoading } from './ScaleLoading';

export type LoaderVariant = 'skeleton' | 'scale' | 'scale-white' | 'trace' | 'espresso';

const VARIANTS: LoaderVariant[] = ['skeleton', 'scale', 'scale-white', 'trace', 'espresso'];
const STORAGE_KEY = 'hone-loader';
const DEFAULT_VARIANT: LoaderVariant = 'skeleton';

export const isScaleVariant = (variant: LoaderVariant) => variant === 'scale' || variant === 'scale-white';

/** `?loader=skeleton|scale|scale-white|trace|espresso` picks a loader for that visit only; otherwise the default. */
export function getLoaderVariant(): LoaderVariant {
  try {
    // Earlier versions remembered the choice on the device; clear it so old picks don't stick.
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable — nothing to clear.
  }
  const fromUrl = new URLSearchParams(window.location.search).get('loader') as LoaderVariant | null;
  return fromUrl && VARIANTS.includes(fromUrl) ? fromUrl : DEFAULT_VARIANT;
}

export function AppLoader({ variant }: { variant: LoaderVariant }) {
  if (variant === 'espresso') return <EspressoLoading />;
  if (isScaleVariant(variant)) return <ScaleLoading />;
  return <MarkTraceLoading />;
}
