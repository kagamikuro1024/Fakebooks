import { Response } from 'express';
import { ApiResponseEnvelope } from '@fakebook/shared';

export function ok<T>(res: Response, data: T, status = 200) {
  const envelope: ApiResponseEnvelope<T> = {
    success: true,
    data,
  };
  return res.status(status).json(envelope);
}

export function fail(res: Response, code: string, message: string, status = 400) {
  const envelope: ApiResponseEnvelope<never> = {
    success: false,
    error: {
      code,
      message,
    },
  };
  return res.status(status).json(envelope);
}
