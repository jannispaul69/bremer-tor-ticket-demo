export type Area = {
  id: string; slug: string; name: string; legal_entity: string | null; tagline: string | null; city: string | null;
  accent: string; logo_url: string | null; contact_email: string | null; ticket_prefix: string; active: boolean; sort: number;
  tracking: TrackingConfig;
  website_url: string | null; hero_image_url: string | null; about: string | null; address: string | null;
  phone?: string | null; opening_hours?: string | null; spaces?: string | null; highlights?: string | null; arrival?: string | null;
  instagram_url?: string | null; facebook_url?: string | null;
};
export type TrackingConfig = {
  meta_pixel_id?: string; tiktok_pixel_id?: string; ga4_id?: string; gads_id?: string; gads_label?: string; gtm_id?: string;
};
export type EventRow = {
  id: string; area_id: string; slug: string; title: string; subtitle: string | null; description: string | null;
  category: string | null; image_url: string | null; venue: string | null; city: string | null;
  starts_at: string; doors_at: string | null; ends_at: string | null; sales_start_at: string | null; sales_end_at: string | null;
  status: "draft" | "published" | "cancelled"; min_age: number | null; max_per_order: number;
  table_booking?: boolean;
  ticket_design?: string;
  presale_info?: string | null; address?: string | null;
  gallery_published?: boolean; gallery_cover_id?: string | null;
};
export type Category = {
  id: string; event_id: string; name: string; description: string | null; price_cents: number; capacity: number; sort: number; active: boolean;
  /** Verkaufszeitraum der Kategorie (leer = immer) */
  sale_starts_at?: string | null; sale_ends_at?: string | null;
  /** Early-Bird-Preis für diese reguläre Kategorie */
  early_bird_for?: string | null;
};
export type CategoryState = "on_sale" | "soon" | "ended" | "sold_out" | "inactive";
export type CategoryOffer = { category_id: string; available: number; state: CategoryState; early_bird_for: string | null; sale_starts_at: string | null; sale_ends_at: string | null };
export type Addon = { id: string; area_id: string; event_id: string | null; name: string; description: string | null; price_cents: number; per_ticket: boolean; sort: number; active: boolean; capacity: number | null; vat_rate?: number };
export type Package = { id: string; event_id: string; category_id: string; name: string; description: string | null; price_cents: number; ticket_count: number; included_addon_ids: string[]; active: boolean };

/** Anzeige-Infos: zu welchem Haus der Artikel gehört (der Warenkorb darf mehrere Häuser enthalten). */
type CartMeta = { quantity: number; label: string; unit_cents: number; house_id?: string; house_name?: string };
export type VoucherDelivery = "email" | "print" | "post";
export type ShipTo = { name: string; street: string; zip: string; city: string };
export type CartItem =
  | ({ type: "ticket"; category_id: string; event_id: string } & CartMeta)
  | ({ type: "package"; package_id: string; event_id: string } & CartMeta)
  | ({ type: "addon"; addon_id: string; event_id: string } & CartMeta)
  | ({ type: "voucher"; area_id: string; amount_cents: number; recipient_name?: string; message?: string; design?: string; delivery?: VoucherDelivery; ship_to?: ShipTo } & CartMeta);

export type Cart = { items: CartItem[] };

// Bildergalerie
export type GalleryAccess = {
  id: string; event_id: string; area_id: string; name: string; email: string | null; token: string; active: boolean;
  expires_at: string | null; last_used_at: string | null; created_at: string;
};
export type Photo = {
  id: string; event_id: string; area_id: string; access_id: string | null; photographer: string | null; path: string; thumb_path: string | null;
  width: number | null; height: number | null; bytes: number | null; original_name: string | null; status: "pending" | "approved" | "rejected";
  sort: number; uploaded_at: string; reviewed_at: string | null;
};
