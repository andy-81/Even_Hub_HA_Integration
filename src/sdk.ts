import { waitForEvenAppBridge } from '@evenrealities/even_hub_sdk';

export type EvenAppBridge = Awaited<ReturnType<typeof waitForEvenAppBridge>>;
export { waitForEvenAppBridge };
