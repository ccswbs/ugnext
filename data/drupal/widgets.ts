import { gql } from "@/lib/graphql";
import { showUnpublishedContent } from "@/lib/show-unpublished-content";
import {
  AccordionFragment,
  BlockFragment,
  ButtonSectionFragment,
  ButtonsFragment,
  CallToActionFragment,
  FeaturedNewsFragment,
  GeneralTextFragment,
  GraduateProgramSummaryFragment,
  ImageOverlayFragment,
  LinksFragment,
  MediaTextFragment,
  ModalVideoFragment,
  NewsSearchFragment,
  NewsWithoutContentFragment,
  ProfileBlockFragment,
  ProfileCardFragment,
  RelatedContentFragment,
  SectionFragment,
  SocialMediaFragment,
  StatisticsFragment,
  StoryFragment,
  StoryModalVideoFragment,
  StoryQuoteFragment,
  TabsFragment,
  TestimonialFragment,
  TestimonialSliderFragment,
} from "@/lib/graphql/types";
import { TestimonialNode } from "@/data/drupal/testimonial";
import { NewsNode } from "@/data/drupal/news";
import { GraduateProgramVariant } from "@/lib/types/graduate-program-variant";
import { parseGraduateProgramVariant } from "@/data/drupal/graduate-program";
import { ContentNode } from "@/data/drupal/nodes/content-node";

export const ACCORDION_FRAGMENT = gql(/* gql */ `
  fragment Accordion on ParagraphAccordionSection {
    __typename
    uuid
    id
    headingLevel
    accordionSectionTitle: title
    accordionDescription {
      processed
    }
    items {
      ... on ParagraphAccordionBlock {
        uuid
        headingLevel
        accordionTitle: title
        text {
          processed
        }
      }
    }
    sectionColumn {
      ...SectionColumn
    }
  }
`);

export const BLOCK_FRAGMENT = gql(/* gql */ `
  fragment Block on ParagraphBlockWidget {
    __typename
    uuid
    sectionColumn {
      ...SectionColumn
    }
    block {
      __typename
      ...BasicBlock
      ...WidgetBlock
    }
    id
  }
`);

export const BUTTONS_FRAGMENT = gql(/* gql */ `
  fragment Buttons on ParagraphButtonWidget {
    __typename
    uuid
    ctaAnalyticsGoal {
      ... on TermGoal {
        action
        name
      }
    }
    ctaHeading {
      processed
    }
    fontAwesomeIcon
    fontAwesomeIconColour {
      ... on TermColourVariable {
        name
      }
    }
    formattedTitle {
      processed
    }
    id
    link {
      title
      url
    }
    style {
      ... on TermButtonStyle {
        name
      }
    }
  }
`);

export const BUTTON_SECTION_FRAGMENT = gql(/* gql */ `
  fragment ButtonSection on ParagraphSectionButton {
    __typename
    uuid
    id
    buttons {
      ...Buttons
    }
    buttonSectionColumn: sectionColumn {
      __typename
      ...SectionColumn
      ...SpecialRegions
    }
  }
`);

export const CALL_TO_ACTION_FRAGMENT = gql(/* gql */ `
  fragment CallToAction on ParagraphCallToAction {
    __typename
    uuid
    id
    sectionColumn {
      ...SectionColumn
    }
    primaryLink {
      title
      url
    }
    secondaryLink {
      title
      url
    }
    buttons {
      ...Buttons
    }
    goal {
      ...Goal
    }
  }
`);

export const FEATURED_NEWS_FRAGMENT = gql(/* gql */ `
  fragment FeaturedNews on ParagraphFeaturedNews {
    __typename
    uuid
    id
    count
    title: newsSearchTitle
    hideImages
    headingLevel
    sectionColumn {
      ...SectionColumn
    }
    articles {
      ...NewsWithoutContent
    }
    categories {
      ...NewsCategory
    }
    units {
      ...Unit
    }
    tags {
      ...Tag
    }
  }
`);

export const GENERAL_TEXT_FRAGMENT = gql(/* gql */ `
  fragment GeneralText on ParagraphGeneralText {
    __typename
    uuid
    id
    sectionColumn {
      ...SectionColumn
    }
    body {
      processed
    }
  }
`);

export const GRADUATE_PROGRAM_SUMMARY = gql(/* gql */ `
  fragment GraduateProgramSummary on ParagraphGraduateProgramSummary {
    __typename
    uuid
    id
    graduateProgramVariation {
      ...GraduateProgramVariant
    }
  }
`);

export const IMAGE_OVERLAY_FRAGMENT = gql(/* gql */ `
  fragment ImageOverlay on ParagraphImageOverlay {
    __typename
    uuid
    id
    backgroundImage {
      ...Image
    }
    imageOverlayContent: content {
      ...GeneralText
      ...ButtonSection
      ...StoryQuote
      ...StoryModalVideo
    }
    imageOverlayStyle: style {
      ... on TermImageOverlayStyle {
        name
      }
    }
    contentAlignment {
      ... on TermAlignmentStyle {
        name
      }
    }
  }
`);

export const LINKS_FRAGMENT = gql(/* gql */ `
  fragment Links on ParagraphLinksWidget {
    __typename
    uuid
    id
    title
    linksDescription: description
    links {
      ... on ParagraphLinkItem {
        url {
          title
          url
        }
        image {
          ...Image
        }
        description
      }
    }
  }
`);

export const MEDIA_TEXT_FRAGMENT = gql(/* gql */ `
  fragment MediaText on ParagraphMediaText {
    __typename
    uuid
    id
    heading: title
    mediaImageSize
    buttonSection {
      ...ButtonSection
    }
    media {
      __typename
      ...Image
      ...RemoteVideo
    }
    mediaAlignment
    mediaImageSize
    mediaIsDecorative
    sectionColumn {
      ...SectionColumn
    }
    headingLevel
    description {
      processed
    }
    background {
      ... on TermBgColor {
        name
      }
    }
  }
`);

export const MODAL_VIDEO_FRAGMENT = gql(/* gql */ `
  fragment ModalVideo on ParagraphModalVideoWidget {
    __typename
    uuid
    id
    video {
      ...RemoteVideo
    }
  }
`);

export const NEWS_SEARCH_FRAGMENT = gql(/* gql */ `
  fragment NewsSearch on ParagraphNewsSearch {
    __typename
    uuid
    id
    newsSearchTitle
    units {
      ...Unit
    }
  }
`);

export const PROFILE_BLOCK_FRAGMENT = gql(/* gql */ `
  fragment ProfileBlock on ParagraphProfileBlock {
    __typename
    id
    sectionColumn {
      ...SectionColumn
    }
    headingLevel
    profileBlockTitle
    profileType {
      ... on TermProfileType {
        name
      }
    }
    researchArea {
      ... on TermResearch {
        name
      }
    }
    unit {
      ... on TermUnit {
        id
        name
        acronym
      }
    }
    acceptingNewGrads
    enableAcceptingNewGrad
    enableNameSearch
    enableResearchFilter
    enableTypeFilter
    enableUnitFilter
  }
`);

export const PROFILE_CARD_FRAGMENT = gql(/* gql */ `
  fragment ProfileCard on ParagraphProfileCard {
    __typename
    id
    profileInfo {
      ... on NodeProfile {
        id
        status
        title
        centralLoginId
        customLink {
          title
          url
        }
        directoryEmail
        directoryOffice
        directoryPhone
        profileJobTitle
        profileFirstName
        path
        profilePicture {
          ...Image
        }
      }
    }
    sectionColumn {
      ...SectionColumn
    }
    showProfileLink
  }
`);

export const SECTION_FRAGMENT = gql(/* gql */ `
  fragment Section on ParagraphSection {
    __typename
    uuid
    id
    heading: title
    headingLevel
    classes
    content {
      __typename
      ...Accordion
      ...Block
      ...FeaturedNews
      ...GeneralText
      ...Links
      ...MediaText
      ...ButtonSection
      ...Tabs
      ...Statistics
      ...ImageOverlay
      ...ProfileBlock
      ...ProfileCard
    }
  }
`);

export const SOCIAL_MEDIA_FRAGMENT = gql(/* gql */ `
  fragment SocialMedia on ParagraphSocialMediaWidget {
    __typename
    uuid
    id
    socialMediaTitle
    headingLevel
    iconAltText
    socialMediaLinks {
      name
      url
      value
    }
  }
`);

export const STATISTICS_FRAGMENT = gql(/* gql */ `
  fragment Statistics on ParagraphStatisticWidget {
    __typename
    uuid
    id
    content {
      ... on ParagraphStatisticItem {
        image {
          ...Image
        }
        fontAwesomeIcon
        represents {
          processed
        }
        value
      }
    }
    style {
      ... on TermStatisticStyle {
        name
      }
    }
  }
`);

export const STORY_FRAGMENT = gql(/* gql */ `
  fragment Story on ParagraphStoryWidget {
    __typename
    uuid
    id
    content {
      ...Statistics
      ...StoryImageCutoutBackground
    }
  }
`);

export const STORY_IMAGE_CUTOUT_BACKGROUND_FRAGMENT = gql(/* gql */ `
  fragment StoryImageCutoutBackground on ParagraphStoryImageCutoutBackground {
    __typename
    id
    backgroundImage {
      ...Image
    }
    foregroundImage {
      ...Image
    }
    title
    text {
      processed
    }
    storyContent: content {
      ...StoryModalVideo
      ...StoryQuote
    }
  }
`);

export const STORY_MODAL_VIDEO_FRAGMENT = gql(/* gql */ `
  fragment StoryModalVideo on ParagraphStoryModalVideo {
    __typename
    uuid
    id
    title {
      processed
    }
    video {
      ...RemoteVideo
    }
  }
`);

export const STORY_QUOTE_FRAGMENT = gql(/* gql */ `
  fragment StoryQuote on ParagraphStoryQuote {
    __typename
    uuid
    id
    quoteContent: content
    quoteSource: source
    quoteDescription: description
    image {
      ...Image
    }
  }
`);

export const TABS_FRAGMENT = gql(/* gql */ `
  fragment Tabs on ParagraphSectionTab {
    __typename
    uuid
    id
    tabs {
      ... on ParagraphTabContent {
        body {
          processed
        }
        title
      }
    }
    sectionColumn {
      ...SectionColumn
    }
  }
`);

export const TESTIMONIAL_SLIDER_FRAGMENT = gql(/* gql */ `
  fragment TestimonialSlider on ParagraphTestimonialSlider {
    __typename
    uuid
    id
    title
    byTitle {
      __typename
      ...Testimonial
    }
    byTags {
      __typename
      ...Tag
    }
  }
`);

export const RELATED_CONTENT_FRAGMENT = gql(/* gql */ `
  fragment RelatedContent on ParagraphRelatedContent {
    __typename
    uuid
    id
    relatedContentHeadingLevel: headingLevel
    content {
      __typename
      ...BasicPageMinimal
    }
    label: contentLabel
  }
`);

export type ProcessedFeaturedNews = FeaturedNewsFragment;

export type ProcessedTestimonialSlider = Omit<TestimonialSliderFragment, "byTags" | "byTitle"> & {
  byTitle: TestimonialFragment[];
  byTags: TestimonialFragment[];
};

export type ProcessedGraduateProgramSummary = Pick<GraduateProgramSummaryFragment, "uuid" | "id" | "__typename"> & {
  program?: GraduateProgramVariant;
};

export type SectionWidget =
  | AccordionFragment
  | BlockFragment
  | ButtonSectionFragment
  | FeaturedNewsFragment
  | GeneralTextFragment
  | ImageOverlayFragment
  | LinksFragment
  | MediaTextFragment
  | ProfileBlockFragment
  | ProfileCardFragment
  | StatisticsFragment
  | TabsFragment
  | {
      __typename: "ParagraphYamlWidget";
    };

export type Widget =
  | AccordionFragment
  | BlockFragment
  | ButtonsFragment
  | ButtonSectionFragment
  | CallToActionFragment
  | FeaturedNewsFragment
  | GeneralTextFragment
  | GraduateProgramSummaryFragment
  | ImageOverlayFragment
  | LinksFragment
  | MediaTextFragment
  | ModalVideoFragment
  | NewsSearchFragment
  | ProfileBlockFragment
  | ProfileCardFragment
  | SectionFragment
  | SocialMediaFragment
  | StatisticsFragment
  | StoryFragment
  | StoryModalVideoFragment
  | StoryQuoteFragment
  | TabsFragment
  | TestimonialSliderFragment
  | RelatedContentFragment
  | {
      __typename: "ParagraphYamlWidget";
    }
  | {
      __typename?: "ParagraphCallToAction";
    };

export type ProcessedSectionWidget = Exclude<SectionWidget, FeaturedNewsFragment> | ProcessedFeaturedNews;

export type ProcessedSection = Omit<SectionFragment, "content"> & {
  content: ProcessedSectionWidget[];
};

export type ProcessedWidget =
  | Exclude<Widget, TestimonialSliderFragment | FeaturedNewsFragment | SectionFragment | GraduateProgramSummaryFragment>
  | ProcessedTestimonialSlider
  | ProcessedFeaturedNews
  | ProcessedGraduateProgramSummary
  | ProcessedSection;

/** Page size of the searches that fill featured news widgets. */
const FEATURED_NEWS_PAGE_SIZE = 20;

export class WidgetProcessor {
  public excludeNewsArticles: Set<string>;
  private draft?: boolean;

  /**
   * Featured news widgets fill up from searches that skip articles earlier widgets already show. The searches all run
   * at once (see `prefetchFeaturedNews`), but the articles are handed out in page order: each widget chains onto this,
   * so widgets higher on the page get the newest articles and no article appears twice.
   */
  private featuredNewsQueue: Promise<unknown> = Promise.resolve();

  /**
   * How many articles the featured news widgets processed so far may take from their searches, in page order. A
   * widget's search fetches enough results to cover its own share plus everything the widgets before it could take.
   */
  private featuredNewsSearchShares: number[] = [];

  /**
   * Cache tags for the other content the processed widgets show, e.g. `NodeNews-123` for a featured article.
   * The node that owns the widgets adds these to its cache entry, so it refreshes when that content changes.
   */
  public readonly cacheTags = new Set<string>();

  /**
   * @param draft Whether to include unpublished content. Defaults to whether draft mode is on.
   */
  constructor(draft?: boolean) {
    this.excludeNewsArticles = new Set();
    this.draft = draft;
  }

  /**
   * Shows a featured news widget's hand-picked articles, then fills it up to its count from a search.
   *
   * The hand-picked articles are reserved straight away, before any widget searches, so no widget's search can show an
   * article another widget picked. The search starts right away too, alongside the other widgets' searches, and the
   * results are handed out in page order once earlier featured news widgets have taken theirs.
   */
  private processFeaturedNews(data: FeaturedNewsFragment): Promise<ProcessedFeaturedNews> {
    const picked: NonNullable<FeaturedNewsFragment["articles"]> = [];

    for (const article of data.articles ?? []) {
      if (!article.status && !this.draft) {
        continue;
      }

      if (picked.length === 7) {
        break;
      }

      picked.push(article);
      this.excludeNewsArticles.add(article.id);
      this.cacheTags.add(ContentNode.getEntityCacheTag(NewsNode.typename, article.id));
    }

    const share = Math.max(data.count - picked.length, 0);
    const earlierShares = this.featuredNewsSearchShares.reduce((total, value) => total + value, 0);
    this.featuredNewsSearchShares.push(share);

    const prefetched = this.prefetchFeaturedNews(data, share, earlierShares);
    // Handled when the widget's turn comes. This stops an unhandled rejection if an earlier widget fails first.
    prefetched.catch(() => {});

    const result = this.featuredNewsQueue.then(() => this.fillFeaturedNews(data, picked, prefetched));
    this.featuredNewsQueue = result.catch(() => {});

    if (!this.draft) {
      return result;
    }

    // In draft mode, show the latest revision of the articles the search added. This runs outside the queue, so it
    // overlaps with the next widget's search instead of holding it up.
    return result.then(async (widget) => {
      const searched = (widget.articles ?? []).slice(picked.length) as NewsWithoutContentFragment[];
      const latest = await NewsNode.getLatestRevisions(searched);

      return {
        ...widget,
        articles: [...(widget.articles ?? []).slice(0, picked.length), ...latest] as NewsWithoutContentFragment[],
      };
    });
  }

  private static getFeaturedNewsFilters(data: FeaturedNewsFragment) {
    return {
      units: data.units?.map((unit) => unit.id) ?? [],
      categories: data.categories?.map((category) => category.id) ?? [],
      tags: data.tags?.map((tag) => tag.id) ?? [],
    };
  }

  /**
   * Fetches every search page a featured news widget could need, all at once.
   *
   * The widget skips articles that are hand-picked anywhere on the page or taken by an earlier widget's search. So it
   * needs at most its own share, plus every hand-picked article, plus the earlier widgets' shares. Waits a microtask
   * first, so every widget on the page has reserved its hand-picked articles.
   */
  private async prefetchFeaturedNews(data: FeaturedNewsFragment, share: number, earlierShares: number) {
    if (share === 0) {
      return [];
    }

    await Promise.resolve();

    const filters = WidgetProcessor.getFeaturedNewsFilters(data);
    const needed = share + this.excludeNewsArticles.size + earlierShares;
    const pages = Math.ceil(needed / FEATURED_NEWS_PAGE_SIZE);

    // Pages past the last one come back empty, which the fill ignores.
    return Promise.all(
      Array.from({ length: pages }, (_, page) =>
        NewsNode.search({ page, pageSize: FEATURED_NEWS_PAGE_SIZE, ...filters, latestRevisions: false })
      )
    );
  }

  /**
   * Fills a featured news widget up to its count from its prefetched search pages, skipping articles already shown.
   * Runs in page order (see `processFeaturedNews`). Fetches further pages only if the prefetched ones run out.
   */
  private async fillFeaturedNews(
    data: FeaturedNewsFragment,
    picked: NonNullable<FeaturedNewsFragment["articles"]>,
    prefetched: Promise<Awaited<ReturnType<typeof NewsNode.search>>[]>
  ): Promise<ProcessedFeaturedNews> {
    const filters = WidgetProcessor.getFeaturedNewsFilters(data);
    const articles: (NonNullable<FeaturedNewsFragment["articles"]>[number] | NewsWithoutContentFragment)[] = [
      ...picked,
    ];

    if (articles.length < data.count) {
      // A new article matching the widget's filters could change what it shows.
      for (const tag of NewsNode.getSearchCacheTags(filters, [])) {
        this.cacheTags.add(tag);
      }
    }

    const pages = await prefetched;
    let page = 0;
    let totalPages = 1;

    while (articles.length < data.count && page < totalPages) {
      // Latest revisions are fetched after the queue, only for the articles shown (see `processFeaturedNews`).
      const extra =
        pages[page] ??
        (await NewsNode.search({ page, pageSize: FEATURED_NEWS_PAGE_SIZE, ...filters, latestRevisions: false }));

      for (const article of extra.results) {
        if (articles.length >= data.count) {
          break;
        }

        if (this.excludeNewsArticles.has(article.id)) {
          continue;
        }

        articles.push(article);
        this.excludeNewsArticles.add(article.id);
        this.cacheTags.add(ContentNode.getEntityCacheTag(NewsNode.typename, article.id));
      }

      page++;
      totalPages = extra.totalPages;
    }

    return {
      ...data,
      articles: articles as NewsWithoutContentFragment[],
    };
  }

  private async processTestimonialSlider(data: TestimonialSliderFragment): Promise<ProcessedTestimonialSlider | null> {
    const showUnpublished = this.draft;

    const byTitle = (data.byTitle ?? []).filter((testimonial) => {
      if (testimonial.__typename === "NodeTestimonial") {
        return testimonial.status || showUnpublished;
      }
      return false;
    }) as TestimonialFragment[];

    // Tag every testimonial the slider names, including unpublished ones, so publishing one refreshes the page.
    for (const testimonial of data.byTitle ?? []) {
      if (testimonial.__typename === "NodeTestimonial") {
        this.cacheTags.add(ContentNode.getEntityCacheTag(testimonial.__typename, testimonial.id));
      }
    }

    const tags =
      data.byTags
        ?.map((tag) => (tag.__typename === "TermTag" ? tag.id : null))
        .filter((tag) => typeof tag === "string") ?? [];

    if (tags.length === 0) {
      if (byTitle.length === 0) {
        return null;
      }
      return {
        ...data,
        byTitle,
        byTags: [],
      };
    }

    const byTags = await TestimonialNode.search({ tags });

    for (const tag of TestimonialNode.getSearchCacheTags(tags, byTags)) {
      this.cacheTags.add(tag);
    }

    if (byTitle.length === 0 && byTags.length === 0) {
      return null;
    }

    return {
      ...data,
      byTitle,
      byTags,
    } as ProcessedTestimonialSlider;
  }

  private async processProfileCard(data: ProfileCardFragment) {
    const profile = data.profileInfo;

    // Tag the profile even when unpublished, so publishing it refreshes the page.
    if (profile?.__typename === "NodeProfile") {
      this.cacheTags.add(ContentNode.getEntityCacheTag(profile.__typename, profile.id));
    }

    if (profile?.__typename === "NodeProfile" && !profile.status && !this.draft) {
      return null;
    }

    return data;
  }

  private async processGraduateProgramSummary(data: GraduateProgramSummaryFragment) {
    const variant = data.graduateProgramVariation;

    // Tag the variant (even when unpublished, so publishing it refreshes the page) and the program it's grouped under.
    if (variant?.__typename === "NodeGraduateProgramVariant") {
      this.cacheTags.add(ContentNode.getEntityCacheTag(variant.__typename, variant.id));

      if (variant.graduateProgramGrouping?.id) {
        this.cacheTags.add(ContentNode.getEntityCacheTag("TermGraduateProgram", variant.graduateProgramGrouping.id));
      }
    }

    if (variant?.__typename === "NodeGraduateProgramVariant" && !variant?.status && !this.draft) {
      return null;
    }

    return {
      __typename: data.__typename,
      id: data.id,
      uuid: data.uuid,
      program: parseGraduateProgramVariant(variant) ?? undefined,
    };
  }

  private async processSection(data: SectionFragment) {
    const promises = data.content.map(async (widget) => {
      switch (widget.__typename) {
        case "ParagraphFeaturedNews":
          return this.processFeaturedNews(widget);
        case "ParagraphProfileCard":
          return this.processProfileCard(widget);
        default:
          return widget;
      }
    });

    const processed = await Promise.all(promises);

    return {
      ...data,
      content: processed.filter((widget) => widget !== null),
    } as ProcessedSection;
  }

  private async processWidget(widget: Widget): Promise<ProcessedWidget | null> {
    switch (widget.__typename) {
      case "ParagraphTestimonialSlider":
        return await this.processTestimonialSlider(widget);
      case "ParagraphSection":
        return await this.processSection(widget);
      case "ParagraphFeaturedNews":
        return await this.processFeaturedNews(widget);
      case "ParagraphGraduateProgramSummary":
        return this.processGraduateProgramSummary(widget);
      case "ParagraphProfileCard":
        return this.processProfileCard(widget);
      default:
        return widget;
    }
  }

  /**
   * Processes widgets in parallel, except featured news, which run in page order (see `processFeaturedNews`).
   * Returns them in their original order, without any that shouldn't show (e.g. unpublished profile cards).
   */
  public async processWidgets(widgets: Widget[]): Promise<ProcessedWidget[]> {
    this.draft ??= await showUnpublishedContent();

    const promises = widgets.map((widget) => this.processWidget(widget));

    const processed = await Promise.all(promises);

    return processed.filter((widget) => widget !== null);
  }
}
