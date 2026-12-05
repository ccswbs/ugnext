import { gql } from "@/lib/graphql";
import { getClient } from "@/lib/apollo";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { EventSeriesFragment } from "@/lib/graphql/types";

export const EVENT_SERIES = gql(/* gql */ `
  fragment EventSeries on EventSeriesUgEvent {
    id
    body {
      processed
    }
    customDate {
      end {
        timestamp
      }
      start {
        timestamp
      }
    }
    eventInstances {
      ... on EventInstanceUgEvent {
        id
        path
        date {
          end {
            timestamp
          }
          start {
            timestamp
          }
        }
      }
    }
    path
    recurType
    status
    title
    costDetails {
      processed
    }
    costRange
    summary
    unit {
      id
      name
    }
  }
`);

export async function getEvents() {
  const showUnpublished = await showUnpublishedContent();
  const client = getClient();

  const { data, error } = await client.query({
    query: gql(/* gql */ `
      query GetEvents {
        ugEventsEventSeries {
          results {
            ... on EventSeriesUgEvent {
              ...EventSeries
            }
          }
        }
      }
    `),
  });

  if (error) {
    console.error(`GraphQL Error: failed to retrieve events:\n\t${error}\n`);
    return [];
  }

  const results = (data?.ugEventsEventSeries?.results ?? []) as EventSeriesFragment[];

  return showUnpublished ? results : results.filter((event) => event.status);
}

export async function getEvent(id: string) {
  const events = await getEvents();

  return events.find((event) => event.id === id) ?? null;
}

// Event pages are routed by instance, so resolve the instance along with the series it belongs to
export async function getEventInstance(instanceId: string) {
  const events = await getEvents();

  for (const series of events) {
    const instance = series.eventInstances.find((item) => item.id === instanceId);

    if (instance) return { series, instance };
  }

  return null;
}

export const VALID_EVENT_PAGE_SIZES = [5, 10, 20, 25, 50];

type EventSearchOptions = {
  page?: number;
  pageSize?: number;
  query?: string;
  units?: string[];
  cost?: string[];
};

// The events view only filters by title, so units, cost and pagination are applied here
export async function getFilteredEvents({ page = 0, pageSize = 20, query, units, cost }: EventSearchOptions) {
  if (!VALID_EVENT_PAGE_SIZES.includes(pageSize)) {
    console.error(`Invalid page size: ${pageSize}. Valid page sizes are: ${VALID_EVENT_PAGE_SIZES.join(", ")}`);

    return { results: [], totalPages: 0, total: 0 };
  }

  const search = query?.trim().toLowerCase() ?? "";

  const filtered = (await getEvents()).filter((event) => {
    if (search && !`${event.title ?? ""} ${event.summary ?? ""}`.toLowerCase().includes(search)) return false;

    if (units?.length && !event.unit?.some((unit) => units.includes(unit.id))) return false;

    if (cost?.length && !event.costRange?.some((value) => cost.includes(String(value)))) return false;

    return true;
  });

  return {
    results: filtered.slice(page * pageSize, (page + 1) * pageSize),
    totalPages: Math.ceil(filtered.length / pageSize),
    total: filtered.length,
  };
}
