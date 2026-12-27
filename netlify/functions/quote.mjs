// Lets the same AI function run on Netlify.
import handler from '../../api/quote.js';
export default async request => {
  let status = 200, body;
  const res = { status(c) { status = c; return this; }, json(o) { body = o; return this; } };
  const input = request.method === 'POST' ? await request.json().catch(() => ({})) : {};
  await handler({ method: request.method, body: input }, res);
  return Response.json(body, { status });
};
export const config = { path: '/api/quote' };
