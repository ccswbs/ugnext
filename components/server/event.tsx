import { notFound } from "next/navigation";
import Link from "next/link";
import { Layout, LayoutContent } from "@uoguelph/react-components/layout";
import { Footer } from "@uoguelph/react-components/footer";
import { Typography } from "@uoguelph/react-components/typography";
import { Breadcrumb, BreadcrumbHome, Breadcrumbs } from "@uoguelph/react-components/breadcrumbs";
import { Header } from "@/components/server/header";
import { HtmlParser } from "@/components/client/html-parser";
import { getEventDateLabel, getEventTimeLabel } from "@/lib/event-date";
import { getEventInstance } from "@/data/drupal/events";
import { EVENT_COST_OPTIONS } from "@/lib/event-cost";

function formatCost(costArray: number[] | null | undefined): string | null {
  if (!costArray || costArray.length === 0) return null;

  const sorted = [...costArray].sort((a, b) => a - b);
  const unique = Array.from(new Set(sorted));

  if (unique.length === 1) {
    switch (unique[0]) {
      case 0:
        return null;
      case 10:
        return "Under $10";
      case 50:
        return "$10 - $50";
      case 100:
        return "$50 - $100";
      case 101:
        return "Over $100";
    }
  }

  return null;
}

function EventDetail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-2 wrap-break-word">
      <span className="font-bold">{label}:</span> {children}
    </div>
  );
}

export async function Event({ id }: { id: string }) {
  const result = await getEventInstance(id);

  if (!result) {
    notFound();
  }

  const { series: event, instance } = result;
  const dateLabel = getEventDateLabel(instance);
  const timeLabel = getEventTimeLabel(instance);
  const otherDates = event.eventInstances
    .filter((item) => item.id !== instance.id)
    .sort((a, b) => (a.date?.start?.timestamp ?? 0) - (b.date?.start?.timestamp ?? 0));
  const units = event.unit ?? [];
  const costs = EVENT_COST_OPTIONS.filter((option) => event.costRange?.includes(Number(option.id)));

  return (
    <Layout>
      <Header />

      <Breadcrumbs>
        <BreadcrumbHome href="/" />
        <Breadcrumb>{event.title}</Breadcrumb>
      </Breadcrumbs>

      <LayoutContent container={true}>

          <Typography type="h1" as="h1">
            {event.title}
          </Typography>

          {(dateLabel || timeLabel) && (
            <Typography type="body" as="p" className="m-0 text-lg">
              <strong>{dateLabel}</strong>
              {timeLabel && <span className="block">{timeLabel}</span>}
            </Typography>
          )}

          {otherDates.length > 0 && (
            <div className="mt-4">
              <Typography type="h5" as="h2" className="mt-0">
                Other dates
              </Typography>
              <ul className="m-0 list-none p-0">
                {otherDates.map((item) => {
                  const time = getEventTimeLabel(item);

                  return (
                    <li key={item.id}>
                      <Link href={item.path ?? ""}>
                        {getEventDateLabel(item)}
                        {time && `, ${time}`}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

        <div>
          {costs.length > 0 && (
            <div>
              {event.costDetails?.processed ? (
                <HtmlParser key="event-cost-details" html={event.costDetails.processed} instructions={undefined} />
              ) : formatCost(event.costRange) ? (
                <EventDetail label="Cost">{formatCost(event.costRange)}</EventDetail>
              ) : null}
            </div>
          )}

          {units.length > 0 && (
            <div>
              <Typography type="h5" as="div" className="mt-0">
                Hosted by
              </Typography>
              <div className="flex flex-col">
                {units.map((unit) => (
                  <span key={unit.id}>{unit.name}</span>
                ))}
              </div>
            </div>
          )}

          <HtmlParser key="body" html={event.body?.processed} />
        </div>
      </LayoutContent>

      <Footer></Footer>
    </Layout>
  );
}
