import React from "react";
import { Layout, LayoutContent } from "@uoguelph/react-components/layout";
import { Footer } from "@uoguelph/react-components/footer";
import { Header } from "@/components/server/header";
import { ProfileNode } from "@/data/drupal/profile";
import type { ProfileFragment } from "@/lib/graphql/types";
import { cacheTag } from "next/cache";
import { DraftModeSiteButton } from "@/components/client/draft-mode/draft-mode-site-button";
import { HtmlParser } from "@/components/client/html-parser";
import { Link } from "@uoguelph/react-components/link";
import { Breadcrumbs } from "@/components/server/breadcrumbs";
import Image from "next/image";
import { Container } from "@uoguelph/react-components/container";
import { Typography } from "@uoguelph/react-components/typography";
import { AadContactInfo } from "@/components/server/aad-contact-info";
import { getIconForUrl, getDisplayText } from "@/lib/ug-utils";
import { ContactEmail, ContactPhone } from "@uoguelph/react-components/contact";
import { List, ListItem } from "@uoguelph/react-components/list";
import { parseTelUrl, slugify } from "@/lib/string-utils";
// import {
//   UniwebAffiliations,
//   UniwebCurrentTeaching,
//   UniwebDegrees,
//   UniwebPublications,
//   UniwebResearchDesc,
//   UniwebResearchInterests
// } from "@/components/server/uniweb-components";
import { FullProfile } from "@/lib/types/profile";

// Component-specific interface that extends the shared FullProfile type
interface ProfileContent extends FullProfile {
  // Additional fields specific to the server component can be added here
}

export type ProfileProps = {
  profile: ProfileFragment;
  pre?: React.ReactNode;
  post?: React.ReactNode;
};

/**
 * Fetches and renders the profile's breadcrumbs. A component of its own so the lookup runs alongside the header and
 * the rest of the profile instead of holding them up.
 */
async function ProfileBreadcrumbs({ profile }: { profile: ProfileFragment }) {
  const breadcrumbs = await ProfileNode.getBreadcrumbs(profile);
  return <Breadcrumbs items={breadcrumbs} />;
}

/**
 * Renders a profile, including its header, breadcrumbs and footer.
 *
 * The rendered output is cached and tagged with the profile's cache tags (e.g. `NodeProfile-123`), so the data fetched
 * by the components below it (menus, breadcrumbs, contact info) is cached with the profile.
 * `pre` and `post` are passed through without becoming part of the cache key.
 */
export async function Profile({ profile, pre, post }: ProfileProps) {
  "use cache";

  cacheTag(...ProfileNode.getCacheTags(profile));

  // The markup below was written against the hand-written FullProfile type.
  const content = profile as unknown as ProfileContent;

  return (
    <Layout>
      <Header primaryNavigation={content.primaryNavigation}></Header>

      {profile.primaryNavigation && <DraftModeSiteButton primaryNavigation={profile.primaryNavigation} />}

      <LayoutContent container={false}>
        <ProfileBreadcrumbs profile={profile} />
        <Container>
          <Typography type="h1" as="h1" className="mb-4">
            {content?.title}
          </Typography>
          {content.credentials && (
            <Typography type="h3" as="p" className="-mt-3">
              {content.credentials}
            </Typography>
          )}
          <div className="md:flex md:gap-6 md:items-start">
            {content.profilePicture && (
              <Image
                alt={content.profilePicture.image.alt ?? ""}
                height={content.profilePicture.image.height}
                width={content.profilePicture.image.width}
                src={content.profilePicture.image.url}
                className="w-full max-w-full md:w-1/3 md:max-w-1/3 object-contain mb-4"
              />
            )}
            <div className="md:flex-1">
              {pre && pre}
              {content.profileJobTitle && (
                <Typography type="h3" as="p" className="mt-0">
                  {content.profileJobTitle}
                </Typography>
              )}
              {content.profileUnit && content.profileUnit.length > 0 && (
                <Typography type="body" as="p" className="mt-0 mb-2">
                  {content.profileUnit.map((unit) => unit.name).join(", ")}
                </Typography>
              )}

              {/* Directory contact info from AAD */}
              {content.centralLoginId && content.centralLoginId.trim() && (
                <div id="contact-info">
                  <AadContactInfo
                    email={`${content.centralLoginId}@uoguelph.ca`}
                    directoryEmail={content.directoryEmail}
                    directoryOffice={content.directoryOffice}
                    directoryPhone={content.directoryPhone}
                  />
                </div>
              )}

              {/* Custom links if available */}
              {content.customLink && content.customLink.length > 0 && (
                <div className="mb-4">
                  {/* Email links first */}
                  {content.customLink
                    .filter((link) => link.url.startsWith("mailto:"))
                    .map((link, idx) => (
                      <div key={`email-${idx}`}>
                        <ContactEmail email={link.url.replace("mailto:", "")} />
                      </div>
                    ))}

                  {/* Tel links second */}
                  {content.customLink
                    .filter((link) => link.url.startsWith("tel:"))
                    .map((link, idx) => (
                      <div key={`tel-${idx}`}>
                        {(() => {
                          const { number, extension } = parseTelUrl(link.url);
                          return <ContactPhone number={number} extension={extension} />;
                        })()}
                      </div>
                    ))}

                  {/* Other links last */}
                  {content.customLink
                    .filter((link) => !link.url.startsWith("mailto:") && !link.url.startsWith("tel:"))
                    .map((link, idx) => (
                      <div key={`other-${idx}`}>
                        <div className="flex items-center gap-2">
                          <i className={`${getIconForUrl(link.url)} fa-fw shrink-0`} aria-hidden="true"></i>
                          <Link href={link.url} className="min-w-0 break-words">
                            {link.title}
                          </Link>
                        </div>
                      </div>
                    ))}
                </div>
              )}

              {/* Profile Fields */}
              {content.profileFields && content.profileFields.length > 0 && (
                <div className="mb-4">
                  {content.profileFields.map((field, index) => (
                    <React.Fragment key={index}>
                      {field.label && (
                        <div className="font-bold mt-2">
                          <HtmlParser html={getDisplayText(field.label)} instructions={undefined} />
                        </div>
                      )}
                      {field.value && (
                        <HtmlParser
                          html={getDisplayText(field.value)}
                          instructions={undefined}
                          useContentsClass={false}
                        />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              )}

              {/* Research Areas */}
              {content.profileResearchAreas?.length && (
                <div className="mb-4">
                  <Typography type="h3" as="h2" className="mt-0 mb-2">
                    Research Areas
                  </Typography>
                  <List as="ul">
                    {content.profileResearchAreas.map((area) => (
                      <ListItem key={area.id}>
                        <Typography type="body" as="span">
                          {area.name}
                        </Typography>
                      </ListItem>
                    ))}
                  </List>
                </div>
              )}
            </div>
          </div>

          {/* Parse and render the Body and Summary fields */}
          {content.body?.summary && (
            <div className="mb-4">
              <HtmlParser key="profile-summary" html={content.body.summary} instructions={undefined} />
            </div>
          )}
          <HtmlParser key="profile-body" html={content.body?.processed ?? ""} instructions={undefined} />

          {/* Render all Profile Sections in order (both regular parts and UniWeb parts) */}
          {content?.profileSections?.map((section, index) => {
            // Regular profile part with custom content
            if (section.profilePartLabel && !section.uniwebSelect) {
              return (
                <div key={section.id || index}>
                  <Typography id={slugify(section.profilePartLabel)} type="h2" as="h2">
                    {section.profilePartLabel}
                  </Typography>
                  <HtmlParser
                    key={section.id}
                    html={section.profilePartText?.processed ?? ""}
                    instructions={undefined}
                  />
                </div>
              );
            }

            // UniWeb profile part
            // if (section.uniwebSelect?.name && content.uniwebId) {
            //   const sectionName = section.uniwebSelect.name;
            //
            //   switch (sectionName) {
            //     case 'Affiliations':
            //       return <UniwebAffiliations key={index} uniwebId={content.uniwebId} />;
            //     case 'Research Description':
            //       return <UniwebResearchDesc key={index} uniwebId={content.uniwebId} />;
            //     case 'Current Teaching':
            //       return <UniwebCurrentTeaching key={index} uniwebId={content.uniwebId} />;
            //     case 'Selected Degrees':
            //       return <UniwebDegrees key={index} uniwebId={content.uniwebId} />;
            //     case 'Selected Publications':
            //       return <UniwebPublications key={index} uniwebId={content.uniwebId} />;
            //     case 'Research Interests':
            //       return <UniwebResearchInterests key={index} uniwebId={content.uniwebId} />;
            //     default:
            //       return null;
            //   }
            // }

            // Empty section or unrecognized format
            return null;
          })}

          {post && post}
        </Container>
      </LayoutContent>

      <Footer></Footer>
    </Layout>
  );
}
