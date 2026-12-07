declare module 'web-push' {
  interface VapidKeys { publicKey: string; privateKey: string }
  interface PushSubscriptionPayload { endpoint: string; keys: { p256dh: string; auth: string } }
  export function generateVAPIDKeys(): VapidKeys;
  export function setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
  export function sendNotification(subscription: PushSubscriptionPayload, payload?: string, options?: Record<string, unknown>): Promise<unknown>;
}
