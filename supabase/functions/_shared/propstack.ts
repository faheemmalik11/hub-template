// Copy of src/lib/crm/propstack.ts. Edit that file and run scripts/build/copy-edge-shared.mjs.
export const PROPSTACK_SOURCE = "propstack";
export const PROPSTACK_API_URL = "https://api.propstack.de/v1";
export const PROPSTACK_PAGE_SIZE = 100;

// The two custom fields added in PropStack's own interface for the payment due date. Keys are
// fixed once created there; confirmed live against the real PropStack API.
export const PROPSTACK_PAYMENT_DUE_DATE_FIELD = "zahlungsziel";
export const PROPSTACK_PAYMENT_DUE_DATE_NOTE_FIELD = "zahlungsziel_hinweis";

// PropStack's native "Realisierter Preis" field (sold_price) rejects writes from the API, so the
// realised price is pushed into this custom field instead. Key fixed once created there.
export const PROPSTACK_REALISED_PRICE_FIELD = "realisierter_verkaufspreis";

// The four custom fields added in PropStack's own interface (group "Provisionsbeteiligung") for
// who gets an internal commission share or a handover bonus. Keys are fixed once created there;
// confirmed live against the real PropStack admin UI on 26 November 2026.
export const PROPSTACK_REFERRER_TIER_FIELD = "tippgeberbonus_stufe";
export const PROPSTACK_COMMISSION_SHARE_USER_FIELD = "interne_provisionsbeteiligung_mitarbeiter";
export const PROPSTACK_COMMISSION_SHARE_MODEL_FIELD = "interne_provisionsbeteiligung_modell";
export const PROPSTACK_HANDOVER_BONUS_USER_FIELD = "ubergabebonus_empfanger";

// The day of first contact with the referred customer, in the same "Provisionsbeteiligung"
// custom-field group as the fields above. Key fixed once created there, 3 December 2026.
export const PROPSTACK_REFERRAL_FIRST_CONTACT_FIELD = "tippgeberbonus_erstkontakt";

// referrer_contact has no dedicated contact-picker custom-field type in PropStack -- confirmed
// live 30 November 2026, not a custom field at all. It is PropStack's existing relationships
// mechanism ("Verknüpfte Kontakte"), the same one `parties` below already reads: a `partner`
// relationship whose free-text `name` is this label, the same convention "Käufer" already uses
// for a buyer relationship. See propstack-seven-fields.md, section 1.
export const PROPSTACK_REFERRER_CONTACT_RELATIONSHIP_NAME = "tippgeber";

// PropStack Dropdown fields return `value` as the leading number parsed out of the option's own
// label ("10 % ohne Kostenabzug" -> 10), not the label text itself -- confirmed live, 30 November
// 2026, against a real property (value: 10/50, pretty_value: null for both options).
const COMMISSION_SHARE_MODEL_BY_CRM_VALUE: Record<
  number,
  SyncedProperty["commission_share_model"]
> = {
  10: "ten_percent_no_cost_deduction",
  50: "fifty_percent_after_costs",
};

// PropStack's own web app, not the REST API: confirmed live by opening a real unit there and
// reading the address bar.
export function propstackUnitUrl(externalId: string): string {
  return `https://crm.propstack.de/app/portfolio/properties/${externalId}`;
}

type LabelledValue<T> = { label?: string | null; value?: T | null } | null | undefined;

export interface PropstackUnit {
  id: number;
  custom_fields?: Record<string, { value?: string | number | null } | null>;
  title?: LabelledValue<string>;
  street?: string | null;
  house_number?: string | null;
  zip_code?: string | null;
  city?: string | null;
  property_status?: { id: number; name: string } | null;
  marketing_type?: string | null;
  rs_type?: string | null;
  object_type?: string | null;
  price?: LabelledValue<number | string>;
  sold_price?: LabelledValue<number | string>;
  sold_date?: string | null;
  living_space?: LabelledValue<number | string>;
  plot_area?: LabelledValue<number | string>;
  number_of_rooms?: LabelledValue<number | string>;
  courtage?: LabelledValue<string>;
  broker_id?: number | null;
  broker?: {
    name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    email?: string | null;
  } | null;
  relationships?: Array<{
    internal_name?: string | null;
    name?: string | null;
    client_id?: number | null;
  }> | null;
  archived?: boolean | null;
  updated_at?: string | null;
}

export interface PropstackUnitPage {
  data: PropstackUnit[];
  meta?: { total_count?: number };
}

export interface SyncedParty {
  role: string;
  external_id: string;
}

export interface SyncedProperty {
  external_id: string;
  code: string;
  name: string;
  address: string | null;
  crm_status: string | null;
  crm_status_id: string | null;
  marketing_type: string | null;
  property_type: string | null;
  usage_type: string | null;
  asking_price: number | null;
  sold_price: number | null;
  sold_on: string | null;
  living_space: number | null;
  plot_area: number | null;
  room_count: number | null;
  commission_note: string | null;
  payment_due_date: string | null;
  payment_due_date_note: string | null;
  referrer_tier_from_crm: number | null;
  referrer_contact_external_id: string | null;
  commission_share_user_external_id: string | null;
  commission_share_model: "ten_percent_no_cost_deduction" | "fifty_percent_after_costs" | null;
  handover_bonus_user_external_id: string | null;
  referral_first_contact_on: string | null;
  broker_external_id: string | null;
  broker_name: string | null;
  broker_email: string | null;
  parties: SyncedParty[];
  archived_in_crm: boolean;
  crm_updated_at: string | null;
  crm_data: Record<string, unknown>;
}

function text(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

const COLUMN_LIMIT = {
  price: { upperLimit: 1e12, scale: 2 },
  area: { upperLimit: 1e8, scale: 2 },
  plotArea: { upperLimit: 1e10, scale: 2 },
  roomCount: { upperLimit: 1e4, scale: 1 },
};

function amount(
  field: LabelledValue<number | string>,
  column: { upperLimit: number; scale: number },
): number | null {
  const value = field?.value;
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return null;
  const factor = 10 ** column.scale;
  const storedMagnitude = Math.abs(Math.round(parsed * factor) / factor);
  return storedMagnitude >= column.upperLimit ? null : parsed;
}

export function streetLine(unit: PropstackUnit): string | null {
  return text([unit.street, unit.house_number].filter(Boolean).join(" "));
}

export function addressLine(unit: PropstackUnit): string | null {
  const town = text([unit.zip_code, unit.city].filter(Boolean).join(" "));
  return text([streetLine(unit), town].filter(Boolean).join(", "));
}

export function propertyCode(unit: PropstackUnit): string {
  return `CRM-${unit.id}`;
}

// PropStack's REST API returns a text/date custom field's value as a string, but a Dropdown or
// Nutzer-Dropdown field's value as a raw number (confirmed live, 30 November 2026) -- text()
// throws on a number (no .trim()), so that case is coerced to a string here rather than widening
// text() itself, which every other caller genuinely expects to stay string-only.
function customField(unit: PropstackUnit, key: string): string | null {
  const value = unit.custom_fields?.[key]?.value;
  return text(typeof value === "number" ? String(value) : value);
}

function customFieldNumber(unit: PropstackUnit, key: string): number | null {
  const value = unit.custom_fields?.[key]?.value;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const parsed = typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function referrerTier(unit: PropstackUnit): number | null {
  return customFieldNumber(unit, PROPSTACK_REFERRER_TIER_FIELD);
}

function commissionShareModel(unit: PropstackUnit): SyncedProperty["commission_share_model"] {
  const raw = customFieldNumber(unit, PROPSTACK_COMMISSION_SHARE_MODEL_FIELD);
  return raw !== null ? (COMMISSION_SHARE_MODEL_BY_CRM_VALUE[raw] ?? null) : null;
}

// The first "partner" relationship named "Tippgeber" (case-insensitive) -- one referrer for now,
// per the client's own instruction, matching Memelstraße 19's real two-referrer case is a later
// slice (propstack-seven-fields.md, Q3).
function referrerContactExternalId(unit: PropstackUnit): string | null {
  const match = (unit.relationships ?? []).find(
    (relationship) =>
      relationship.internal_name === "partner" &&
      relationship.name?.trim().toLowerCase() === PROPSTACK_REFERRER_CONTACT_RELATIONSHIP_NAME,
  );
  return match?.client_id ? String(match.client_id) : null;
}

function referralFirstContactOn(unit: PropstackUnit): string | null {
  return customField(unit, PROPSTACK_REFERRAL_FIRST_CONTACT_FIELD)?.slice(0, 10) ?? null;
}

function brokerName(unit: PropstackUnit): string | null {
  const broker = unit.broker;
  if (!broker) return null;
  return text(broker.name) ?? text([broker.first_name, broker.last_name].filter(Boolean).join(" "));
}

export function toSyncedProperty(unit: PropstackUnit): SyncedProperty {
  const street = streetLine(unit);
  const city = text(unit.city);
  const location = street && city ? `${street}, ${city}` : (street ?? city);
  return {
    external_id: String(unit.id),
    code: propertyCode(unit),
    name: text(unit.title?.value) ?? location ?? propertyCode(unit),
    address: addressLine(unit),
    crm_status: text(unit.property_status?.name),
    crm_status_id: unit.property_status ? String(unit.property_status.id) : null,
    marketing_type: text(unit.marketing_type),
    property_type: text(unit.rs_type),
    usage_type: text(unit.object_type),
    asking_price: amount(unit.price, COLUMN_LIMIT.price),
    sold_price: amount(unit.sold_price, COLUMN_LIMIT.price),
    sold_on: text(unit.sold_date)?.slice(0, 10) ?? null,
    living_space: amount(unit.living_space, COLUMN_LIMIT.area),
    plot_area: amount(unit.plot_area, COLUMN_LIMIT.plotArea),
    room_count: amount(unit.number_of_rooms, COLUMN_LIMIT.roomCount),
    commission_note: text(unit.courtage?.value),
    payment_due_date: customField(unit, PROPSTACK_PAYMENT_DUE_DATE_FIELD)?.slice(0, 10) ?? null,
    payment_due_date_note: customField(unit, PROPSTACK_PAYMENT_DUE_DATE_NOTE_FIELD),
    referrer_tier_from_crm: referrerTier(unit),
    referrer_contact_external_id: referrerContactExternalId(unit),
    commission_share_user_external_id: customField(unit, PROPSTACK_COMMISSION_SHARE_USER_FIELD),
    commission_share_model: commissionShareModel(unit),
    handover_bonus_user_external_id: customField(unit, PROPSTACK_HANDOVER_BONUS_USER_FIELD),
    referral_first_contact_on: referralFirstContactOn(unit),
    broker_external_id: unit.broker_id ? String(unit.broker_id) : null,
    broker_name: brokerName(unit),
    broker_email: text(unit.broker?.email),
    parties: (unit.relationships ?? []).flatMap((relationship) =>
      relationship.internal_name && relationship.client_id
        ? [{ role: relationship.internal_name, external_id: String(relationship.client_id) }]
        : [],
    ),
    archived_in_crm: unit.archived === true,
    crm_updated_at: text(unit.updated_at),
    crm_data: unit as unknown as Record<string, unknown>,
  };
}
