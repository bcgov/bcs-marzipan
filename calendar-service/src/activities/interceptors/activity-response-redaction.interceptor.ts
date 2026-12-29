import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import type { AuthUser } from '@corpcal/shared';
import {
  isActivityListItemPayload,
  isActivityResponsePayload,
  redactActivityResponse,
} from '@corpcal/shared/utils';

function redactActivityPayload(item: unknown, user: AuthUser): unknown {
  if (isActivityResponsePayload(item) || isActivityListItemPayload(item)) {
    return redactActivityResponse(item, user);
  }
  return item;
}

function isPaginatedActivityListData(data: unknown): data is {
  items: unknown[];
  totalItems: number;
  page: number;
  limit: number;
} {
  if (data === null || typeof data !== 'object') return false;
  const o = data as Record<string, unknown>;
  return (
    Array.isArray(o.items) &&
    typeof o.totalItems === 'number' &&
    typeof o.page === 'number' &&
    typeof o.limit === 'number'
  );
}

function isTerminalProbeData(data: unknown): data is {
  matches: unknown[];
  legacyMatches: unknown[];
  terminalMatchCount: number;
} {
  if (data === null || typeof data !== 'object') return false;
  const o = data as Record<string, unknown>;
  return (
    Array.isArray(o.matches) &&
    Array.isArray(o.legacyMatches) &&
    typeof o.terminalMatchCount === 'number'
  );
}

function redactSuccessDataBody(
  body: unknown,
  user: AuthUser | undefined
): unknown {
  if (!user || body === null || typeof body !== 'object') return body;
  const envelope = body as Record<string, unknown>;
  if (envelope.success !== true || !('data' in envelope)) return body;
  const data = envelope.data;

  if (isActivityResponsePayload(data)) {
    return {
      ...envelope,
      data: redactActivityResponse(data, user),
    };
  }

  if (isActivityListItemPayload(data)) {
    return {
      ...envelope,
      data: redactActivityResponse(data, user),
    };
  }

  if (isPaginatedActivityListData(data)) {
    return {
      ...envelope,
      data: {
        ...data,
        items: data.items.map((item) => redactActivityPayload(item, user)),
      },
    };
  }

  if (isTerminalProbeData(data)) {
    return {
      ...envelope,
      data: {
        ...data,
        matches: data.matches.map((item) => redactActivityPayload(item, user)),
        legacyMatches: data.legacyMatches.map((item) =>
          redactActivityPayload(item, user)
        ),
      },
    };
  }

  if (
    Array.isArray(data) &&
    data.length > 0 &&
    (isActivityResponsePayload(data[0]) || isActivityListItemPayload(data[0]))
  ) {
    return {
      ...envelope,
      data: data.map((item) => redactActivityPayload(item, user)),
    };
  }

  return body;
}

/**
 * Applies field-level view redaction to ActivityResponse payloads in `{ success, data }` bodies.
 * Skips non-activity `data` (categories, history, etc.) via {@link isActivityResponsePayload}.
 */
@Injectable()
export class ActivityResponseRedactionInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const user = request.user;

    return next
      .handle()
      .pipe(map((body: unknown) => redactSuccessDataBody(body, user)));
  }
}
