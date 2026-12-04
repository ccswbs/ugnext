import {
  Breadcrumbs as BreadcrumbsComponent,
  Breadcrumb,
  BreadcrumbHome,
} from "@uoguelph/react-components/breadcrumbs";
import type { Breadcrumb as BreadcrumbData } from "@/data/drupal/nodes/content-node";

/**
 * Renders a node's breadcrumbs (from its class's `getBreadcrumbs`), with a home link first. Renders an empty
 * breadcrumb bar if there are none.
 */
export function Breadcrumbs({ items }: { items: BreadcrumbData[] }) {
  return (
    <BreadcrumbsComponent className="text-base">
      {items.length > 0 && <BreadcrumbHome href="/" />}

      {items.map((breadcrumb, index) => {
        if (breadcrumb.url) {
          return (
            <Breadcrumb className="text-base" key={`${breadcrumb.url}-${index}`} href={breadcrumb.url}>
              {breadcrumb.title}
            </Breadcrumb>
          );
        }

        return <Breadcrumb key={`${breadcrumb.title}-${index}`}>{breadcrumb.title}</Breadcrumb>;
      })}
    </BreadcrumbsComponent>
  );
}
