declare module 'web-push' {
  interface VapidKeys { publicKey: string; privateKey: string }
  interface PushSubscriptionPayload { endpoint: string; keys: { p256dh: string; auth: string } }
  const webpush: {
    generateVAPIDKeys(): VapidKeys;
    setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
    sendNotification(subscription: PushSubscriptionPayload, payload?: string, options?: Record<string, unknown>): Promise<unknown>;
  };
  export = webpush;
}
