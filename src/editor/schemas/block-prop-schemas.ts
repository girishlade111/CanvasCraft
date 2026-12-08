import { z } from 'zod';
import type { BlockType } from '@/lib/editor-types';
import { EXTENDED_PROP_SCHEMAS } from './extended-prop-schemas';

const MAX_STR = 50_000;
const MAX_HTML = 250_000;
const MAX_URL = 2_000_000;

const str = (max = MAX_STR) => z.string().max(max);
const linkItemSchema = z
  .object({
    label: str(500).default('Link'),
    url: str(MAX_URL).default('#'),
  })
  .passthrough();

const imageItemSchema = z
  .object({
    src: str(MAX_URL).default(''),
    alt: str(1000).default(''),
  })
  .passthrough();

const slideItemSchema = z
  .object({
    src: str(MAX_URL).default(''),
    title: str(500).default(''),
    caption: str(2000).default(''),
  })
  .passthrough();

const faqItemSchema = z
  .object({
    question: str(1000).default(''),
    answer: str(10_000).default(''),
  })
  .passthrough();

const formFieldSchema = z
  .object({
    id: str(200),
    name: str(200),
    label: str(500),
    type: z.enum(['text', 'email', 'phone', 'textarea', 'select', 'checkbox', 'radio', 'date', 'file']),
    required: z.boolean().optional(),
    placeholder: str(500).optional(),
    options: z.array(str(500)).max(100).optional(),
    step: z.number().int().min(1).max(20).optional(),
  })
  .passthrough();

export const NavbarPropsSchema = z
  .object({
    brand: str(500).optional(),
    showCart: z.boolean().optional(),
    showSearch: z.boolean().optional(),
    links: z.array(linkItemSchema).max(50).optional(),
  })
  .passthrough();

export const HeroPropsSchema = z
  .object({
    title: str(2000).optional(),
    subtitle: str(10_000).optional(),
    buttonLabel: str(500).optional(),
    buttonUrl: str(MAX_URL).optional(),
    secondaryLabel: str(500).optional(),
    secondaryUrl: str(MAX_URL).optional(),
    image: str(MAX_URL).optional(),
  })
  .passthrough();

export const ContainerPropsSchema = z
  .object({
    maxWidth: str(100).optional(),
    direction: z.enum(['column', 'row']).optional(),
    gap: str(100).optional(),
    align: str(100).optional(),
    justify: str(100).optional(),
  })
  .passthrough();

export const GridPropsSchema = z
  .object({
    columns: z.number().finite().min(1).max(12).optional(),
    gap: str(100).optional(),
    minColWidth: str(100).optional(),
  })
  .passthrough();

export const ColumnsPropsSchema = z
  .object({
    ratio: z.enum(['1:1', '2:1', '1:2']).optional(),
    gap: str(100).optional(),
    stackOnMobile: z.boolean().optional(),
  })
  .passthrough();

export const HeadingPropsSchema = z
  .object({
    text: str(2000).optional(),
    level: z.enum(['h1', 'h2', 'h3']).optional(),
    align: z.enum(['left', 'center', 'right']).optional(),
  })
  .passthrough();

export const TextPropsSchema = z
  .object({
    text: str().optional(),
    align: z.enum(['left', 'center', 'right']).optional(),
  })
  .passthrough();

export const RichTextPropsSchema = z
  .object({
    html: str(MAX_HTML).optional(),
  })
  .passthrough();

export const ButtonPropsSchema = z
  .object({
    label: str(500).optional(),
    url: str(MAX_URL).optional(),
    variant: z.enum(['solid', 'outline']).optional(),
  })
  .passthrough();

export const ImagePropsSchema = z
  .object({
    src: str(MAX_URL).optional(),
    alt: str(1000).optional(),
    caption: str(2000).optional(),
  })
  .passthrough();

export const GalleryPropsSchema = z
  .object({
    columns: z.number().finite().min(1).max(8).optional(),
    images: z.array(imageItemSchema).max(100).optional(),
  })
  .passthrough();

export const CarouselPropsSchema = z
  .object({
    autoplay: z.boolean().optional(),
    slides: z.array(slideItemSchema).max(50).optional(),
  })
  .passthrough();

export const TabsPropsSchema = z
  .object({
    tabs: z
      .array(
        z
          .object({
            title: str(500).default('Tab'),
            content: str(20_000).default(''),
          })
          .passthrough()
      )
      .max(30)
      .optional(),
  })
  .passthrough();

export const AccordionPropsSchema = z
  .object({
    items: z.array(faqItemSchema).max(100).optional(),
  })
  .passthrough();

export const TablePropsSchema = z
  .object({
    headers: z.array(str(500)).max(30).optional(),
    rows: z.array(z.array(str(2000)).max(30)).max(500).optional(),
  })
  .passthrough();

export const MapPropsSchema = z
  .object({
    address: str(1000).optional(),
    zoom: z.number().finite().min(1).max(22).optional(),
    height: z.number().finite().min(80).max(2000).optional(),
  })
  .passthrough();

export const SocialIconsPropsSchema = z
  .object({
    align: z.enum(['left', 'center']).optional(),
    links: z
      .array(
        z
          .object({
            platform: str(200).default('Link'),
            url: str(MAX_URL).default('#'),
          })
          .passthrough()
      )
      .max(30)
      .optional(),
  })
  .passthrough();

export const SearchBarPropsSchema = z
  .object({
    placeholder: str(500).optional(),
    scope: z.enum(['all', 'pages', 'blog', 'shop']).optional(),
  })
  .passthrough();

export const AudioPropsSchema = z
  .object({
    title: str(500).optional(),
    artist: str(500).optional(),
    src: str(MAX_URL).optional(),
  })
  .passthrough();

export const FeaturesPropsSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            title: str(500).default(''),
            text: str(5000).default(''),
          })
          .passthrough()
      )
      .max(50)
      .optional(),
  })
  .passthrough();

export const PricingPropsSchema = z
  .object({
    plans: z
      .array(
        z
          .object({
            name: str(500).default(''),
            price: str(100).default(''),
            features: str(10_000).default(''),
            cta: str(500).default(''),
            url: str(MAX_URL).default('#'),
            highlighted: z.boolean().optional(),
          })
          .passthrough()
      )
      .max(20)
      .optional(),
  })
  .passthrough();

export const TestimonialPropsSchema = z
  .object({
    quote: str(5000).optional(),
    author: str(500).optional(),
    role: str(500).optional(),
  })
  .passthrough();

export const StatsCounterPropsSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            value: str(200).default(''),
            label: str(500).default(''),
          })
          .passthrough()
      )
      .max(20)
      .optional(),
  })
  .passthrough();

export const CountdownPropsSchema = z
  .object({
    title: str(500).optional(),
    targetDate: str(100).optional(),
    expiredText: str(500).optional(),
  })
  .passthrough();

export const FaqPropsSchema = AccordionPropsSchema;

export const FormPropsSchema = z
  .object({
    title: str(500).optional(),
    recipient: str(2000).optional(),
    buttonLabel: str(500).optional(),
    multiStep: z.boolean().optional(),
    successMessage: str(2000).optional(),
    fields: z.array(formFieldSchema).max(100).optional(),
  })
  .passthrough();

export const NewsletterPropsSchema = z
  .object({
    title: str(500).optional(),
    subtitle: str(2000).optional(),
    buttonLabel: str(500).optional(),
    placeholder: str(500).optional(),
  })
  .passthrough();

export const BookingPropsSchema = z
  .object({
    title: str(500).optional(),
    subtitle: str(2000).optional(),
  })
  .passthrough();

export const ProductGridPropsSchema = z
  .object({
    title: str(500).optional(),
    columns: z.number().finite().min(1).max(6).optional(),
    showFilter: z.boolean().optional(),
  })
  .passthrough();

export const BlogFeedPropsSchema = z
  .object({
    title: str(500).optional(),
    collectionId: str(200).optional(),
    columns: z.number().finite().min(1).max(6).optional(),
    showSearch: z.boolean().optional(),
    showComments: z.boolean().optional(),
  })
  .passthrough();

export const MemberPortalPropsSchema = z
  .object({
    title: str(500).optional(),
    subtitle: str(2000).optional(),
    protectedContent: str(20_000).optional(),
  })
  .passthrough();

export const PopupPropsSchema = z
  .object({
    triggerLabel: str(500).optional(),
    title: str(500).optional(),
    body: str(5000).optional(),
    ctaLabel: str(500).optional(),
    ctaUrl: str(MAX_URL).optional(),
    autoTrigger: z.enum(['none', 'delay', 'exit']).optional(),
    delaySeconds: z.number().finite().min(0).max(3600).optional(),
  })
  .passthrough();

export const DividerPropsSchema = z
  .object({
    spacing: z.number().finite().min(0).max(400).optional(),
  })
  .passthrough();

export const SpacerPropsSchema = z
  .object({
    height: z.number().finite().min(0).max(2000).optional(),
  })
  .passthrough();

export const VideoPropsSchema = z
  .object({
    url: str(MAX_URL).optional(),
  })
  .passthrough();

export const EmbedPropsSchema = z
  .object({
    html: str(MAX_HTML).optional(),
  })
  .passthrough();

export const FooterPropsSchema = z
  .object({
    text: str(1000).optional(),
    links: z.array(linkItemSchema).max(50).optional(),
  })
  .passthrough();

export const BLOCK_PROP_SCHEMAS: Record<BlockType, z.ZodType<Record<string, unknown>>> = {
  Navbar: NavbarPropsSchema,
  Hero: HeroPropsSchema,
  Container: ContainerPropsSchema,
  Grid: GridPropsSchema,
  Columns: ColumnsPropsSchema,
  Heading: HeadingPropsSchema,
  Text: TextPropsSchema,
  RichText: RichTextPropsSchema,
  Button: ButtonPropsSchema,
  Image: ImagePropsSchema,
  Gallery: GalleryPropsSchema,
  Carousel: CarouselPropsSchema,
  Tabs: TabsPropsSchema,
  Accordion: AccordionPropsSchema,
  Table: TablePropsSchema,
  Map: MapPropsSchema,
  SocialIcons: SocialIconsPropsSchema,
  SearchBar: SearchBarPropsSchema,
  Audio: AudioPropsSchema,
  Features: FeaturesPropsSchema,
  Pricing: PricingPropsSchema,
  Testimonial: TestimonialPropsSchema,
  StatsCounter: StatsCounterPropsSchema,
  Countdown: CountdownPropsSchema,
  FAQ: FaqPropsSchema,
  Form: FormPropsSchema,
  Newsletter: NewsletterPropsSchema,
  Booking: BookingPropsSchema,
  ProductGrid: ProductGridPropsSchema,
  BlogFeed: BlogFeedPropsSchema,
  MemberPortal: MemberPortalPropsSchema,
  Popup: PopupPropsSchema,
  Divider: DividerPropsSchema,
  Spacer: SpacerPropsSchema,
  Video: VideoPropsSchema,
  Embed: EmbedPropsSchema,
  Footer: FooterPropsSchema,
  ...EXTENDED_PROP_SCHEMAS,
};

export interface PropValidationResult {
  ok: boolean;
  value?: Record<string, unknown>;
  error?: string;
}

export function validateBlockProps(type: BlockType, candidate: unknown): PropValidationResult {
  const schema = BLOCK_PROP_SCHEMAS[type];
  if (!schema) {
    return { ok: false, error: `Unknown block type "${String(type)}".` };
  }
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, error: 'Block properties must be a plain object.' };
  }
  const parsed = schema.safeParse(candidate);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: first ? `${first.path.join('.') || 'props'}: ${first.message}` : 'Invalid block properties.',
    };
  }
  return { ok: true, value: parsed.data };
}
