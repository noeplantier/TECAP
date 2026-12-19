export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = 'user' | 'admin' | 'partner' | 'staff';
export type LeadStatus =
  | 'PREINSCRIT'
  | 'EMAIL_VALIDE'
  | 'COMPTE_CRÉÉ'
  | 'INSCRIT TÉCAP NIGHT'
  | 'PASS GÉNÉRÉ'
  | 'PASS UTILISÉ';
export type PartnershipStatus = 'prospect' | 'active' | 'paused';
export type QrSupport = 'coaster' | 'stand' | 'poster' | 'table' | 'plaque' | 'sticker';
export type VenuePlan = 'launch' | 'premium' | 'evenings';
export type VenueCategory =
  'bar' | 'pub' | 'club' | 'restaurant' | 'festival' | 'organizer' | 'other';
export type MemberRole = 'owner' | 'staff';
export type OfferKind = 'happy_hour' | 'student' | 'free_entry' | 'event' | 'other';
export type EventInterestKind = 'interested' | 'going';
export type PassState = 'generated' | 'used' | 'invalid';
export type CatchStatus = 'pending' | 'accepted' | 'declined' | 'alternative' | 'expired';

export type TableContract<Row extends object, Insert extends object = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Partial<Insert>;
  Relationships: Array<{
    foreignKeyName: string;
    columns: string[];
    isOneToOne: boolean;
    referencedRelation: string;
    referencedColumns: string[];
  }>;
};

type Base = { id: string; created_at: string };
type Profile = Base & {
  first_name: string;
  birth_date: string;
  city: string;
  bio: string;
  avatar_path: string | null;
  role: UserRole;
  is_18_plus_verified: boolean;
  consent_terms_at: string | null;
  consent_notifications_at: string | null;
  consent_sms_at: string | null;
  city_slug: string | null;
  gender: string | null;
  seeking: string | null;
  discover_visible: boolean;
  location_consent: boolean;
  updated_at: string;
  occupation: string;
  favorite_outing: string | null;
  interests: string[];
  favorite_places: string[];
};
type ProfilePhoto = {
  id: string;
  user_id: string;
  object_path: string;
  sort_order: number;
  caption: string;
  created_at: string;
};
type LaunchArea = {
  slug: string;
  name: string;
  department: string;
  country_code: string;
  timezone: string;
  center_lat: number;
  center_lng: number;
  initial_radius_km: number;
  is_open: boolean;
  waitlist_threshold: number;
  created_at: string;
};
type Preinscription = Base & {
  public_id: string | null;
  row_number: number;
  first_name: string;
  age: number;
  email: string;
  phone: string | null;
  city: string;
  referral_code: string | null;
  source: string | null;
  status: LeadStatus;
  venue_id: string | null;
  qr_link_id: string | null;
  phone_normalized: string | null;
  email_validated_at: string | null;
  confirm_token_hash: string | null;
  confirm_token_expires_at: string | null;
  consent_terms_at: string | null;
  consent_launch_at: string | null;
  consent_sms_at: string | null;
  consent_partners_at: string | null;
  anonymized_at: string | null;
};
type Event = Base & {
  name: string;
  city: string;
  venue: string;
  starts_at: string;
  ends_at: string;
  cover_path: string | null;
  is_published: boolean;
  venue_id: string | null;
  description: string;
  /** Free practical line (entrance, dress code, ...). */
  info: string;
};
type EventParticipant = {
  event_id: string;
  user_id: string;
  bracelet_choice: string | null;
  joined_at: string;
};
type EveningStatus = Base & {
  user_id: string;
  city: string;
  status_type: string;
  venue: string | null;
  expires_at: string;
};
type Pass = Base & {
  event_id: string;
  user_id: string;
  offer: string;
  qr_token_hash: string;
  state: PassState;
  generated_at: string;
  used_at: string | null;
};
type PassScan = Base & {
  pass_id: string;
  scanned_by: string;
  scan_source: string;
  outcome: string;
};
type Swipe = { actor_id: string; target_id: string; direction: string; created_at: string };
type Match = Base & { user_a: string; user_b: string };
type Message = Base & { match_id: string; sender_id: string; body: string };
type AuditLog = Base & {
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Json;
};
type Conversation = Base & { match_id: string; updated_at: string };
type CatchRequest = Base & {
  match_id: string | null;
  sender_id: string;
  receiver_id: string;
  intent: string;
  venue_optional: string | null;
  time_option: string | null;
  message_optional: string | null;
  status: CatchStatus;
  alternative_message_optional: string | null;
  expires_at: string;
  responded_at: string | null;
  client_request_id: string | null;
};
type Notification = Base & {
  user_id: string;
  type: string;
  title: string;
  body: string;
  data: Json;
  read_at: string | null;
};
type LikesUsage = {
  user_id: string;
  window_started_at: string;
  likes_used: number;
  updated_at: string;
};
type Purchase = Base & {
  user_id: string;
  product_id: string;
  purchase_type: string;
  store_transaction_id: string | null;
  status: string;
  started_at: string;
  expires_at: string | null;
  remaining_uses: number | null;
};
type Boost = Base & { user_id: string; starts_at: string; ends_at: string; status: string };
type Report = Base & {
  reporter_id: string;
  reported_user_id: string | null;
  message_id: string | null;
  reason: string;
  details: string | null;
  status: string;
};
type Block = { blocker_id: string; blocked_id: string; created_at: string };
type PrivateLocation = {
  user_id: string;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  consented_at: string;
  updated_at: string;
  expires_at: string | null;
};
type DevicePushToken = Base & {
  user_id: string;
  provider: 'expo' | 'apns' | 'fcm';
  token: string;
  platform: 'ios' | 'android' | 'web';
  device_id: string | null;
  last_seen_at: string;
  disabled_at: string | null;
  updated_at: string;
};
type PointOfInterest = Base & {
  city_slug: string;
  category: 'tecap_event' | 'bar' | 'restaurant' | 'club' | 'concert' | 'hotspot' | 'user_plan';
  name: string;
  subtitle: string;
  description: string;
  latitude: number;
  longitude: number;
  participant_count: number;
  accent: 'pink' | 'gold' | 'magenta';
  icon: string;
  is_premium: boolean;
  is_published: boolean;
  starts_at: string | null;
  action: 'event' | 'outings' | 'invite' | 'profile';
  updated_at: string;
};

type Venue = Base & {
  name: string;
  city_slug: string;
  description: string;
  address: string;
  hours: string;
  vibe: string;
  photo_paths: string[];
  plan: VenuePlan | null;
  is_published: boolean;
  is_promoted: boolean;
  updated_at: string;
  /** Set by the database from the name, then fixed. */
  slug: string;
  category: VenueCategory | null;
  /** Both or neither: a venue is a public place, so exact coordinates are fine. */
  latitude: number | null;
  longitude: number | null;
  logo_path: string | null;
  phone: string;
  /** http(s) only; empty when there is none. */
  website: string;
  practical_info: string;
  /** Reserved for later plans: nothing reads it, only TÉCAP writes it. */
  entitlements: Record<string, unknown>;
};
type VenuePrivate = {
  venue_id: string;
  status: PartnershipStatus;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  created_at: string;
  updated_at: string;
};
type QrLink = Base & {
  venue_id: string;
  code: string;
  support: QrSupport;
  is_active: boolean;
  revoked_at: string | null;
};
type VenueFigures = {
  venue_id: string;
  venue_name: string;
  city_slug: string;
  scans: number;
  registrations: number;
  validated: number;
  /** Confirmed sign-ups per scan; null without any scan. */
  conversion: number | null;
};
type QrLinkFigures = {
  id: string;
  venue_id: string;
  venue_name: string;
  code: string;
  support: QrSupport;
  is_active: boolean;
  revoked_at: string | null;
  created_at: string;
  scans: number;
  registrations: number;
  validated: number;
};
type FiguresPeriod = { p_from?: string; p_to?: string };
type VenueMember = { venue_id: string; user_id: string; created_at: string; role: MemberRole };
/** A user's own state for an event. Written only through set_event_interest(). */
type EventInterest = {
  user_id: string;
  event_id: string;
  kind: EventInterestKind;
  created_at: string;
};
/** Totals per event, for the venue's members and TÉCAP admins. No identity. */
type EventInterestSummary = {
  event_id: string;
  venue_id: string;
  event_name: string;
  starts_at: string;
  interested: number;
  going: number;
};
type Offer = Base & {
  venue_id: string;
  title: string;
  description: string;
  valid_from: string;
  valid_until: string;
  is_published: boolean;
  updated_at: string;
  kind: OfferKind;
  /** An event of the same venue, for an "event" offer. */
  event_id: string | null;
};

type InsertOf<Row extends object> = Partial<Row> & Omit<Row, 'id' | 'created_at'>;

export type Database = {
  __InternalSupabase: { PostgrestVersion: '14.5' };
  public: {
    Tables: {
      profiles: TableContract<
        Profile,
        // Everything except these four columns has a database default or is nullable.
        Pick<Profile, 'id' | 'first_name' | 'birth_date' | 'city'> &
          Partial<Omit<Profile, 'id' | 'first_name' | 'birth_date' | 'city'>>
      >;
      profile_photos: TableContract<
        ProfilePhoto,
        Pick<ProfilePhoto, 'user_id' | 'object_path'> &
          Partial<Pick<ProfilePhoto, 'id' | 'sort_order' | 'caption'>>
      >;
      launch_areas: TableContract<LaunchArea, Omit<LaunchArea, 'created_at'>>;
      // No client access: written through register_preregistration and join_zone_waitlist.
      preinscriptions: TableContract<
        Preinscription,
        Pick<Preinscription, 'first_name' | 'age' | 'email' | 'city'> & Partial<Preinscription>
      >;
      events: TableContract<Event, Omit<InsertOf<Event>, 'info'> & Partial<Pick<Event, 'info'>>>;
      event_participants: TableContract<EventParticipant, EventParticipant>;
      evening_statuses: TableContract<EveningStatus, InsertOf<EveningStatus>>;
      passes: TableContract<Pass, InsertOf<Pass>>;
      pass_scans: TableContract<PassScan, InsertOf<PassScan>>;
      swipes: TableContract<Swipe, Swipe>;
      matches: TableContract<Match, InsertOf<Match>>;
      messages: TableContract<Message, InsertOf<Message>>;
      admin_audit_log: TableContract<AuditLog, InsertOf<AuditLog>>;
      conversations: TableContract<Conversation, InsertOf<Conversation>>;
      catch_tonight_requests: TableContract<CatchRequest, InsertOf<CatchRequest>>;
      notifications: TableContract<Notification, InsertOf<Notification>>;
      likes_usage: TableContract<LikesUsage, LikesUsage>;
      purchases: TableContract<Purchase, InsertOf<Purchase>>;
      boosts: TableContract<Boost, InsertOf<Boost>>;
      reports: TableContract<Report, InsertOf<Report>>;
      blocks: TableContract<Block, Block>;
      user_location_private: TableContract<PrivateLocation, PrivateLocation>;
      device_push_tokens: TableContract<DevicePushToken, InsertOf<DevicePushToken>>;
      points_of_interest: TableContract<PointOfInterest, InsertOf<PointOfInterest>>;
      venues: TableContract<Venue, Pick<Venue, 'name' | 'city_slug'> & Partial<Venue>>;
      venue_members: TableContract<
        VenueMember,
        Pick<VenueMember, 'venue_id' | 'user_id'> & Partial<VenueMember>
      >;
      // Read only: written through set_event_interest().
      event_interest: TableContract<EventInterest, never>;
      venue_private: TableContract<
        VenuePrivate,
        Pick<VenuePrivate, 'venue_id'> & Partial<VenuePrivate>
      >;
      // Read only: created and revoked through the admin functions.
      qr_links: TableContract<QrLink, never>;
      offers: TableContract<
        Offer,
        Pick<Offer, 'venue_id' | 'title' | 'valid_until'> & Partial<Offer>
      >;
    };
    Views: Record<string, never>;
    Functions: {
      validate_pass: { Args: { pass_id: string; scan_source?: string }; Returns: Json };
      record_swipe: { Args: { target_id: string; direction: string }; Returns: Json };
      get_discover_candidates: {
        Args: {
          p_city_slug?: string;
          p_limit?: number;
          p_cursor?: string;
          p_min_age?: number;
          p_max_age?: number;
          p_max_distance_km?: number;
        };
        Returns: Json;
      };
      get_like_quota: { Args: Record<string, never>; Returns: Json };
      get_blocked_profiles: { Args: Record<string, never>; Returns: Json };
      get_public_profile_details: { Args: { p_profile: string }; Returns: Json };
      get_my_visited_places: { Args: Record<string, never>; Returns: Json };
      get_partner_feed: { Args: { p_city_slug?: string }; Returns: Json };
      admin_create_venue: {
        Args: { p_name: string; p_city_slug: string; p_owner: string; p_plan?: VenuePlan };
        Returns: string;
      };
      admin_add_venue_member: { Args: { p_venue: string; p_user: string }; Returns: undefined };
      admin_venue_members: {
        Args: { p_venue: string };
        Returns: { user_id: string; first_name: string; email: string; role: MemberRole }[];
      };
      admin_add_venue_member_by_email: {
        Args: { p_venue: string; p_email: string; p_role?: MemberRole };
        Returns: 'added' | 'already_member' | 'unknown_account';
      };
      admin_set_member_role: {
        Args: { p_venue: string; p_user: string; p_role: MemberRole };
        Returns: undefined;
      };
      /** `p_kind: null` clears the state. Returns the state that applies afterwards. */
      set_event_interest: {
        Args: { p_event: string; p_kind: EventInterestKind | null };
        Returns: EventInterestKind | null;
      };
      get_event_interest_summary: { Args: { p_venue?: string }; Returns: EventInterestSummary[] };
      is_venue_owner: { Args: { p_venue: string }; Returns: boolean };
      admin_remove_venue_member: { Args: { p_venue: string; p_user: string }; Returns: undefined };
      get_conversation_summaries: { Args: Record<string, never>; Returns: Json };
      get_conversation_messages: {
        Args: { p_match_id: string; p_before_at?: string; p_before_id?: string; p_limit?: number };
        Returns: Json;
      };
      get_match_profiles: { Args: { p_match_ids: string[] }; Returns: Json };
      send_chat_message: {
        Args: { p_match_id: string; p_body: string; p_client_message_id: string };
        Returns: Json;
      };
      mark_conversation_read: { Args: { p_match_id: string }; Returns: Json };
      get_unread_message_count: { Args: Record<string, never>; Returns: number };
      get_evening_hotspots: {
        Args: { p_city_slug?: string; p_min_members?: number; p_limit?: number };
        Returns: Json;
      };
      expire_evening_statuses: { Args: Record<string, never>; Returns: number };
      is_staff_or_admin: { Args: Record<string, never>; Returns: boolean };
      get_points_of_interest: {
        Args: { p_city_slug?: string; p_category?: string; p_limit?: number };
        Returns: Json;
      };
      block_profile: { Args: { p_target: string }; Returns: undefined };
      unblock_profile: { Args: { p_target: string }; Returns: undefined };
      report_profile: {
        Args: { p_target: string; p_reason: string; p_details?: string; p_message_id?: string };
        Returns: string;
      };
      send_catch_request: {
        Args: {
          p_match_id: string;
          p_intent: string;
          p_venue?: string;
          p_time_option?: string;
          p_message?: string;
          p_client_request_id?: string;
        };
        Returns: Json;
      };
      respond_to_catch_request: {
        Args: { p_request_id: string; p_status: string; p_alternative_message?: string };
        Returns: Json;
      };
      list_catch_requests: { Args: { p_match_id?: string }; Returns: Json };
      expire_catch_requests: { Args: Record<string, never>; Returns: number };
      delete_own_account: { Args: Record<string, never>; Returns: undefined };
      get_zone_waitlist_status: { Args: { p_city_slug: string }; Returns: Json };
      join_zone_waitlist: {
        Args: {
          p_city_slug: string;
          p_first_name: string;
          p_age: number;
          p_email: string;
          p_consent: boolean;
        };
        Returns: Json;
      };
      get_rennes_waitlist_status: { Args: Record<string, never>; Returns: Json };
      record_qr_scan: { Args: { p_code: string; p_visit?: string }; Returns: Json };
      register_preregistration: {
        Args: {
          p_first_name: string;
          p_age: number;
          p_email: string;
          p_city_slug: string;
          p_consent_terms: boolean;
          p_consent_launch?: boolean;
          p_consent_sms?: boolean;
          p_consent_partners?: boolean;
          p_phone?: string;
          p_code?: string;
          p_website?: string;
        };
        Returns: Json;
      };
      confirm_preregistration: { Args: { p_token: string }; Returns: Json };
      admin_create_qr_link: {
        Args: { p_venue: string; p_support: QrSupport };
        Returns: string;
      };
      admin_revoke_qr_link: { Args: { p_link: string }; Returns: undefined };
      admin_regenerate_qr_link: { Args: { p_link: string }; Returns: string };
      admin_qr_links: { Args: { p_venue?: string }; Returns: QrLinkFigures[] };
      is_platform_admin: { Args: Record<string, never>; Returns: boolean };
      admin_anonymize_preregistration: { Args: { p_email: string }; Returns: boolean };
      admin_venue_ranking: {
        Args: FiguresPeriod & { p_city_slug?: string };
        Returns: VenueFigures[];
      };
      admin_global_counter: { Args: Record<string, never>; Returns: Json };
      get_my_venue_stats: { Args: FiguresPeriod; Returns: VenueFigures[] };
      join_rennes_waitlist: {
        Args: { p_first_name: string; p_age: number; p_email: string; p_consent: boolean };
        Returns: Json;
      };
    };
    Enums: {
      user_role: UserRole;
      lead_status: LeadStatus;
      pass_state: PassState;
      venue_plan: VenuePlan;
      partnership_status: PartnershipStatus;
      venue_category: VenueCategory;
      offer_kind: OfferKind;
      qr_support: QrSupport;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<Name extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][Name]['Row'];
export type TablesInsert<Name extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][Name]['Insert'];
export type TablesUpdate<Name extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][Name]['Update'];
