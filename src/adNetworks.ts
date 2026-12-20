import type { AdConversionTarget } from './adConversionTarget.ts';
import { metaTarget } from './metaCapi.ts';
import { redditTarget } from './redditCapi.ts';

export const AD_NETWORKS: Array<(env: NodeJS.ProcessEnv) => AdConversionTarget | undefined> = [redditTarget, metaTarget];
