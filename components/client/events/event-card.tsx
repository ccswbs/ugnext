"use client";

import { EventSeriesFragment } from "@/lib/graphql/types";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faClock } from "@awesome.me/kit-7993323d0c/icons/classic/regular";
import { twMerge } from "tailwind-merge";
import { Typography } from "@uoguelph/react-components/typography";
import { LazyLink as Link } from "@/components/client/widgets/lazy-link";
import { TIME_ZONE, getDisplayInstance, getEventDateLabel, getEventTimeLabel, toDate } from "@/lib/event-date";

const SUMMARY_MAX_LENGTH = 160;

function getSummaryText(summary?: string | null) {
  if (!summary) return "";

  const text = summary
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  return text.length > SUMMARY_MAX_LENGTH ? `${text.slice(0, SUMMARY_MAX_LENGTH).trimEnd()}…` : text;
}

// Classes that switch the date to a single large line once the "events" container (the listing grid) reaches
// the given width; written out in full for Tailwind
const STACKED_DATE_CLASSES = {
  "3xl": {
    row: "@3xl/events:flex-col @3xl/events:gap-3",
    time: "@3xl/events:w-auto @3xl/events:items-start",
    compact: "@3xl/events:hidden",
    stacked: "@3xl/events:block",
  },
  "4xl": {
    row: "@4xl/events:flex-col @4xl/events:gap-3",
    time: "@4xl/events:w-auto @4xl/events:items-start",
    compact: "@4xl/events:hidden",
    stacked: "@4xl/events:block",
  },
} as const;

export function EventCard({
  data,
  className,
  showSummary = true,
  simplifiedLayout = false,
  stackedDateFrom,
}: {
  data: EventSeriesFragment;
  className?: string;
  showSummary?: boolean;
  // Larger padding
  simplifiedLayout?: boolean;
  // Show the date on a single large line once the parent "events" container reaches this width
  stackedDateFrom?: keyof typeof STACKED_DATE_CLASSES;
}) {
  const instance = getDisplayInstance(data);
  const startTimestamp = instance?.date?.start?.timestamp;
  const start = startTimestamp ? toDate(startTimestamp) : null;
  const dateLabel = instance ? getEventDateLabel(instance) : "";
  const timeLabel = instance ? getEventTimeLabel(instance) : "";
  const summary = showSummary ? getSummaryText(data.summary) : "";

  const month = start
    ? start.toLocaleDateString("en-US", { month: "short", timeZone: TIME_ZONE }).toUpperCase()
    : "";
  const day = start ? start.toLocaleDateString("en-US", { day: "numeric", timeZone: TIME_ZONE }) : "";

  const stacked = stackedDateFrom ? STACKED_DATE_CLASSES[stackedDateFrom] : null;

  return (
    <Link
      key={data.id}
      href={instance?.path ?? ""}
      className={twMerge(
        "w-full block hover:bg-grey-light-bg focus:bg-grey-light-bg focus:outline-none transition-colors",
        simplifiedLayout ? "p-6" : "p-4",
        className
      )}
    >
      <div className={twMerge("flex gap-6", stacked?.row)}>
        {start && (
          <time
            dateTime={start.toISOString()}
            aria-label={dateLabel}
            className={twMerge("flex flex-col items-center shrink-0 w-12 leading-none", stacked?.time)}
          >
            <span aria-hidden="true" className={twMerge("text-md font-bold uppercase", stacked?.compact)}>
              {month}
            </span>
            <span aria-hidden="true" className={twMerge("text-4xl font-bold", stacked?.compact)}>
              {day}
            </span>
            {stacked && (
              <span aria-hidden="true" className={twMerge("hidden text-4xl font-bold", stacked.stacked)}>
                {`${month.charAt(0)}${month.slice(1).toLowerCase()} ${day}`}
              </span>
            )}
          </time>
        )}

        <div className="flex flex-col gap-1 min-w-0">
          <Typography as="h3" type="h4" className="font-bold m-0">
            {data.title}
          </Typography>

          {timeLabel && (
            <span className="flex items-center gap-1.5 text-sm">
              <FontAwesomeIcon icon={faClock} aria-hidden="true" />
              {timeLabel}
            </span>
          )}

          {summary && (
            <Typography as="p" type="body">
              {summary}
            </Typography>
          )}
        </div>
      </div>
    </Link>
  );
}
