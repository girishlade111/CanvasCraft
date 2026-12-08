import type { PluginDefinition } from './editor-types';

export const builtInPlugins: PluginDefinition[] = [
  {
    id: 'plg-announcement',
    name: 'Top Announcement Ribbon',
    version: '1.2.0',
    author: 'CanvasCraft Core',
    description: 'Displays a dismissible promo banner at the top of your published site.',
    category: 'Marketing',
    enabled: true,
    htmlTemplate: '<div style="background:{{accent}};color:#fff;text-align:center;padding:8px 16px;font-size:13px;">{{text}}</div>',
    defaultProps: { text: 'Free shipping on orders over $100 | Use code SAVE10', accent: '#1b6c80' },
  },
  {
    id: 'plg-whatsapp',
    name: 'Floating WhatsApp Chat',
    version: '1.0.4',
    author: 'CanvasCraft Commerce',
    description: 'Adds a floating quick-chat button in the bottom-right corner of live sites.',
    category: 'Utility',
    enabled: true,
    htmlTemplate: '<a href="https://wa.me/{{phone}}" target="_blank" rel="noopener noreferrer" style="position:fixed;right:20px;bottom:20px;z-index:45;background:#16a34a;color:#fff;padding:10px 16px;border-radius:999px;font-size:13px;font-weight:500;text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,0.18)">{{label}}</a>',
    defaultProps: { label: 'Chat on WhatsApp', phone: '919800000000' },
  },
  {
    id: 'plg-trust-badges',
    name: 'Checkout Trust Strip',
    version: '1.1.0',
    author: 'CanvasCraft Commerce',
    description: 'Displays SSL, Verified Payments, and 7-day Return badges below product grids.',
    category: 'Commerce',
    enabled: false,
    htmlTemplate: '<div style="display:flex;gap:16px;justify-content:center;flex-wrap:wrap;padding:14px;border-top:1px solid #e5e7eb;font-size:12px;opacity:.75"><span>256-bit SSL Checkout</span><span>Razorpay &amp; Stripe Ready</span><span>Easy 7-Day Returns</span></div>',
    defaultProps: {},
  },
  {
    id: 'plg-reading-progress',
    name: 'Blog Reading Progress Bar',
    version: '1.0.0',
    author: 'Editorial Labs',
    description: 'Adds a thin scroll progress indicator on blog and article pages.',
    category: 'UI',
    enabled: false,
    htmlTemplate: '<div id="cc-read-bar" style="position:fixed;top:0;left:0;height:3px;width:0;background:#1b6c80;z-index:60;transition:width 80ms linear"></div>',
    defaultProps: {},
  },
];

export const pluginSdkDocs = `// CanvasCraft Plugin SDK v1
// Define a custom plugin JSON or JS snippet:
{
  "id": "plg-custom-banner",
  "name": "My Custom Widget",
  "version": "1.0.0",
  "author": "Your Name",
  "category": "Custom",
  "description": "Renders a custom widget using {{prop}} interpolation",
  "htmlTemplate": "<div class='cc-plugin-box'>{{headline}}</div>",
  "defaultProps": { "headline": "Hello from Plugin SDK" }
}`;
