export default async function handler(request: any, response: any) {
  const { app } = await import('../../../server/src/app.js');
  return app(request, response);
}
