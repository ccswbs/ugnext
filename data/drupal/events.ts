import { gql } from "@/lib/graphql";
import { getClient } from "@/lib/apollo";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import { EventFragment } from "@/lib/graphql/types";

export const EVENT_SUMMARY = gql(/* gql */ `
  fragment EventSummary on EventInstanceUgEvent {
    id
    status
    date {
      start {
        timestamp
      }
      end {
        timestamp
      }
    }
    eventseriesId {
      ... on EventSeriesUgEvent {
        title
        costDetails {
          processed
        }
        costRange
        summary
        status
        unit {
          id
          name
        }
      }
    }
  }
`);

export const EVENT_FRAGMENT = gql(/* gql */ `
  fragment Event on EventInstanceUgEvent {
    ...EventSummary
    eventseriesId {
      ... on EventSeriesUgEvent {
        body {
          processed
        }
      }
    }
  }
`);

export async function getEvents() {
  const showUnpublished = await showUnpublishedContent();
  const client = getClient();

  const { data, error } = await client.query({
    query: gql(/* gql */ `
      query GetEvents {
        ugEventsEventInstances {
          results {
            ...Event
          }
        }
      }
    `),
  });

  if (error) {
    console.error(`GraphQL Error: failed to retrieve events:\n\t${error}\n`);
    return [];
  }

  const results = (data?.ugEventsEventInstances?.results ?? []) as EventFragment[];

  return showUnpublished ? results : results.filter((event) => event.status);
}

export async function getEvent(id: string) {
  const events = await getEvents();

  return events.find((event) => event.id === id) ?? null;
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
    const series = event.eventseriesId;

    if (search && !`${series?.title ?? ""} ${series?.summary ?? ""}`.toLowerCase().includes(search)) return false;

    if (units?.length && !series?.unit?.some((unit) => units.includes(unit.id))) return false;

    if (cost?.length && !series?.costRange?.some((value) => cost.includes(String(value)))) return false;

    return true;
  });

  return {
    results: filtered.slice(page * pageSize, (page + 1) * pageSize),
    totalPages: Math.ceil(filtered.length / pageSize),
    total: filtered.length,
  };
}
