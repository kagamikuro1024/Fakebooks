import { env } from '../../config/env';
import { mockAiGateway } from './mock';
import { liveAiGateway } from './client';
import { IAiGateway } from './types';

export const aiGateway: IAiGateway = env.AI_MODE === 'live' ? liveAiGateway : mockAiGateway;
export default aiGateway;
export * from './types';
