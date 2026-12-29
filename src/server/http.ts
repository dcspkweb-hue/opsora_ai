
import "server-only";

import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { featureForApiPath } from "@/config/features";
import {
  getSessionFromRequest,
  hasFeature,
  hasRole,
  type Session,
} from "./auth/session";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Optional machine-readable reason, sent as `code` for clients to act on. */
    public code?: string,
  ) {
    super(message);
  }
}

type Ctx<P> = {
  req: Request;
  params: P;
  session: Session;
};

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Protect browser-based state-changing requests against CSRF.
 * Bearer-token requests are intended for mobile/API clients and are exempt.
 */
// export function assertSameOrigin(req: Request) {
//   if (!UNSAFE_METHODS.has(req.method.toUpperCase())) {
//     return;
//   }

//   const authorization = req.headers.get("authorization");

//   if (authorization?.startsWith("Bearer ")) {
//     return;
//   }

//   const appUrl = process.env.APP_URL;

//   if (!appUrl) {
//     throw new Error("APP_URL must be configured.");
//   }

//   let expectedOrigin: string;

//   try {
//     expectedOrigin = new URL(appUrl).origin;
//   } catch {
//     throw new Error("APP_URL must be a valid absolute URL.");
//   }

//   const originHeader = req.headers.get("origin");
//   const refererHeader = req.headers.get("referer");

//   let requestOrigin: string | null = null;

//   if (originHeader) {
//     if (originHeader !== "null") {
//       try {
//         requestOrigin = new URL(originHeader).origin;
//       } catch {
//         requestOrigin = null;
//       }
//     }
//   } else if (refererHeader) {
//     try {
//       requestOrigin = new URL(refererHeader).origin;
//     } catch {
//       requestOrigin = null;
//     }
//   }

//   if (!requestOrigin || requestOrigin !== expectedOrigin) {
//     throw new ApiError(403, "Request origin is not allowed");
//   }
// }


export function assertSameOrigin(req: Request) {
  if (!UNSAFE_METHODS.has(req.method.toUpperCase())) {
    return;
  }

  // Native mobile clients use the explicit mobile client header
  // or Bearer authentication and do not necessarily send Origin.
  const authorization = req.headers.get("authorization");

  if (authorization?.startsWith("Bearer ")) {
    return;
  }

  // The mobile app signs in without a cookie. A request that carries the browser
  // session cookie is a browser request, whatever its headers claim, so it must
  // pass the origin check below.
  const hasSessionCookie = /(?:^|;\s*)opsora_session=/.test(req.headers.get("cookie") ?? "");
  if (req.headers.get("x-client-type") === "mobile" && !hasSessionCookie) {
    return;
  }

  const appUrl = process.env.APP_URL;

  if (!appUrl) {
    throw new Error("APP_URL must be configured.");
  }

  let expectedOrigin: string;

  try {
    expectedOrigin = new URL(appUrl).origin;
  } catch {
    throw new Error("APP_URL must be a valid absolute URL.");
  }

  const originHeader = req.headers.get("origin");
  const refererHeader = req.headers.get("referer");

  let requestOrigin: string | null = null;

  if (originHeader) {
    if (originHeader !== "null") {
      try {
        requestOrigin = new URL(originHeader).origin;
      } catch {
        requestOrigin = null;
      }
    }
  } else if (refererHeader) {
    try {
      requestOrigin = new URL(refererHeader).origin;
    } catch {
      requestOrigin = null;
    }
  }

  if (!requestOrigin || requestOrigin !== expectedOrigin) {
    throw new ApiError(403, "Request origin is not allowed");
  }
}

/** JSON bodies above this are refused before they're read (memory-exhaustion guard). */
export const MAX_JSON_BYTES = 256 * 1024;

/**
 * Refuse oversized JSON bodies up front. File uploads (multipart) have their own,
 * tighter limits in their routes.
 */
export function assertBodySize(req: Request, max = MAX_JSON_BYTES) {
  if (!UNSAFE_METHODS.has(req.method.toUpperCase())) return;
  const type = req.headers.get("content-type") ?? "";
  if (type.startsWith("multipart/form-data")) return;
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(declared) && declared > max) {
    throw new ApiError(413, "That request is too large");
  }
}

/**
 * Wraps authenticated API route handlers:
 * - checks request origin for browser state-changing requests
 * - validates cookie or Bearer-token sessions
 * - enforces minimum roles
 * - converts errors into JSON responses
 */
export function route<P = Record<string, string>>(
  fn: (ctx: Ctx<P>) => Promise<unknown>,
  opts: { minRole?: Role } = {},
) {
  return async (req: Request, context: { params: Promise<P> }) => {
    try {
      assertSameOrigin(req);
      assertBodySize(req);

      const session = await getSessionFromRequest(req);

      if (!session) {
        throw new ApiError(401, "Not signed in");
      }

      const feature = featureForApiPath(new URL(req.url).pathname);

      if (feature && !hasFeature(session, feature)) {
        throw new ApiError(
          403,
          "This feature is turned off for your company",
        );
      }

      if (opts.minRole && !hasRole(session, opts.minRole)) {
        throw new ApiError(
          403,
          "You don't have permission for this",
        );
      }

      const data = await fn({
        req,
        params: await context.params,
        session,
      });

      return data instanceof Response
        ? data
        : Response.json(data ?? { ok: true });
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}

export function toErrorResponse(err: unknown) {
  unstable_rethrow(err);

  if (err instanceof ZodError) {
    return Response.json(
      {
        error: "Please check the form",
        details: err.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  if (err instanceof ApiError) {
    return Response.json(
      err.code ? { error: err.message, code: err.code } : { error: err.message },
      { status: err.status },
    );
  }

  if (
    typeof err === "object" &&
    err &&
    "code" in err &&
    (err as { code?: string }).code === "P1001"
  ) {
    console.error("Database not reachable", err);

    // Don't describe the infrastructure to the outside world in production.
    return Response.json(
      {
        error:
          process.env.NODE_ENV === "production"
            ? "The service is temporarily unavailable. Please try again shortly."
            : "The database is not reachable. Is PostgreSQL running? (npm run db:up)",
      },
      { status: 503 },
    );
  }

  console.error(err);

  return Response.json(
    { error: "Something went wrong" },
    { status: 500 },
  );
}