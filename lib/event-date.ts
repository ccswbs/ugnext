import { EventSeriesFragment } from "@/lib/graphql/types";

type EventInstance = EventSeriesFragment["eventInstances"][number];

export const TIME_ZONE = "America/Toronto";

// Drupal timestamps are in seconds
export const toDate = (timestamp: number) => new Date(timestamp * 1000);

function formatDate(timestamp: number) {
  return toDate(timestamp).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: TIME_ZONE,
  });
}

function formatTime(timestamp: number) {
  return toDate(timestamp).toLocaleTimeString("en-CA", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  });
}

function formatShortDate(timestamp: number) {
  return toDate(timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: TIME_ZONE });
}

type EventDate = { date?: EventInstance["date"] | null };

// The instance to show for a series: the next one that hasn't ended, or the last one if they're all in the past
export function getDisplayInstance(series: EventSeriesFragment, now = Date.now() / 1000) {
  const instances = [...series.eventInstances].sort(
    (a, b) => (a.date?.start?.timestamp ?? 0) - (b.date?.start?.timestamp ?? 0)
  );

  return (
    instances.find((instance) => (instance.date?.end?.timestamp ?? instance.date?.start?.timestamp ?? 0) >= now) ??
    instances[instances.length - 1] ??
    null
  );
}

export function getEventDateLabel(event: EventDate) {
  const start = event.date?.start?.timestamp;
  const end = event.date?.end?.timestamp;

  if (!start) return "";

  const startDate = formatDate(start);
  const endDate = end ? formatDate(end) : "";

  return endDate && endDate !== startDate ? `${startDate} - ${endDate}` : startDate;
}

export function getEventTimeLabel(event: EventDate) {
  const start = event.date?.start?.timestamp;
  const end = event.date?.end?.timestamp;

  if (!start) return "";

  const startTime = formatTime(start);

  if (!end) return startTime;

  const endTime = formatTime(end);

  // Multi-day events need the end date to be unambiguous
  if (formatDate(start) !== formatDate(end)) {
    return `${startTime} - ${formatShortDate(end)}, ${endTime}`;
  }

  return endTime !== startTime ? `${startTime} - ${endTime}` : startTime;
}
