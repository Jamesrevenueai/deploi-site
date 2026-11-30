/**
 * The engine templates offered inside Shopify, in a module with no other imports, so server code that only needs
 * this list (lib/app/scope.ts) does not load the pack registry (lib/shopify/embedded.ts imports every pack).
 * Hidden: Supplier Coordinator (needs purchase orders imported on the web app; the embedded app has no import page)
 * and Competitor & Trend Watcher (reads other stores' public pages; two implementations still await a decision,
 * docs/COMPETITOR-WATCHER-DECISION.md).
 */
import type { TemplateKey } from '../agents/templates'

export const EMBEDDED_TEMPLATES: readonly TemplateKey[] = ['inventory_watcher', 'supplier_chaser', 'store_health_checker']

export const isEmbeddedTemplate = (key: string) => (EMBEDDED_TEMPLATES as readonly string[]).includes(key)
