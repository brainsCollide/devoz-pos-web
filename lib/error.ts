export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export function need(ok: unknown, message: string, status = 400): asserts ok { if (!ok) throw new HttpError(status, message); }
