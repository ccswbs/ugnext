import { CombinedGraphQLErrors, HttpLink, ServerError } from "@apollo/client";
import { registerApolloClient, ApolloClient, InMemoryCache } from "@apollo/client-integration-nextjs";
import { PersistedQueryLink } from "@apollo/client/link/persisted-queries";
import { RetryLink } from "@apollo/client/link/retry";
import type { ErrorLike } from "@apollo/client";
import { GraphQLFormattedError } from "graphql/error";
import crypto from "node:crypto";
import introspection from "@/lib/graphql/possible-types";

function sha256(data: string) {
  const hash = crypto.createHash("sha256");
  hash.update(data);
  return hash.digest("hex");
}

const DRUPAL_BASE_URL = (process.env.NEXT_PUBLIC_DRUPAL_BASE_URL ?? "https://api.liveugconthub.uoguelph.dev").replace(
  /\/+(?=\?|#|$)/g,
  ""
);

function getTypename(obj: unknown, ...path: (string | number)[]) {
  let current = obj;

  for (const key of path) {
    if (current && typeof current === "object" && key in current) {
      current = current[key as keyof typeof current];
    } else {
      return null;
    }
  }

  if (current && typeof current === "object" && "__typename" in current) {
    return current["__typename"] as string | null;
  }

  return null;
}

function formatGraphQLError(data: unknown, e: GraphQLFormattedError) {
  if (!Array.isArray(e.path) || e.path.length === 0) return e.message;

  const paths: (string | number)[][] = [];

  for (let i = 1; i <= e.path.length; i++) {
    paths.push(e.path.slice(0, i));
  }

  const path: (string | number)[] = paths.map((path) => {
    const typename = getTypename(data, ...path);
    const lastIndex = path.length - 1;

    if (typename) {
      return `${path[lastIndex]} (${typename})`;
    }

    return path[lastIndex];
  });

  return `${e.message} @ ${path.join(" -> ")}`;
}

CombinedGraphQLErrors.formatMessage = (errors, options) => {
  const formatted = errors.map((e) => formatGraphQLError(options.result.data, e)).join("\n");

  return `${formatted || options.defaultFormatMessage(errors)}`;
};

const persistedQueryLink = new PersistedQueryLink({
  sha256,
  useGETForHashedQueries: true,
});

// parseInt returns NaN (not null/undefined) for a missing env var, so `?? fallback` never applies.
// A NaN attempt limit means RetryLink retries forever with no delay, hammering Drupal while it is overloaded.
function envInt(name: string, fallback: number) {
  const value = parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) ? value : fallback;
}

const retryLink = new RetryLink({
  delay: {
    initial: envInt("GRAPHQL_RETRY_INITIAL_DELAY", 500),
    max: envInt("GRAPHQL_RETRY_MAX_DELAY", 10000),
    jitter: true,
  },
  attempts: {
    max: envInt("GRAPHQL_RETRY_MAX_ATTEMPTS", 5),
    retryIf: (error, operation) => {
      const RETRYABLE_STATUS_CODES = new Set([408, 425, 429, 500, 502, 503, 504]);

      if (ServerError.is(error) && RETRYABLE_STATUS_CODES.has(error.statusCode)) {
        console.warn(
          `GraphQL Warning: retrying ${operation.operationName ?? "operation"} (status ${error.statusCode}): ${error.message}`
        );
        return true;
      }

      return false;
    },
  },
});

const httpLink = new HttpLink({
  // this needs to be an absolute url, as relative urls cannot be used in SSR
  uri: `${DRUPAL_BASE_URL}/graphql`,
  headers: {
    "api-key": process.env.DRUPAL_API_KEY ?? "",
  },
});

export const { getClient, query } = registerApolloClient(() => {
  return new ApolloClient({
    cache: new InMemoryCache({ possibleTypes: introspection.possibleTypes }),
    link: retryLink.concat(persistedQueryLink).concat(httpLink),
    defaultOptions: {
      query: {
        errorPolicy: "all",
        // The client is created per request and results are cached by Next.js ("use cache"), so Apollo's cache is
        // never read back. Skipping it saves normalizing and re-reading every response, which is costly for large
        // widget queries.
        fetchPolicy: "no-cache",
      },
      watchQuery: {
        errorPolicy: "all",
      },
      mutate: {
        errorPolicy: "all",
      },
    },
  });
});

export function handleGraphQLError(error: ErrorLike | undefined): never {
  if (!error) {
    throw new Error("An unexpected error occurred in a GraphQL query.");
  }

  throw error;
}
