export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  public: {
    Tables: {
      access_rules: {
        Row: {
          created_at: string;
          id: string;
          plan_ids: string[];
          price_refs: NonNullable<Json>;
          rental_hours: number | null;
          requirement: Database["public"]["Enums"]["access_requirement"];
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          plan_ids?: string[];
          price_refs?: NonNullable<Json>;
          rental_hours?: number | null;
          requirement?: Database["public"]["Enums"]["access_requirement"];
          title_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          plan_ids?: string[];
          price_refs?: NonNullable<Json>;
          rental_hours?: number | null;
          requirement?: Database["public"]["Enums"]["access_requirement"];
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "access_rules_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: true;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      account_blocks: {
        Row: {
          account_id: string;
          blocked_id: string;
          created_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          blocked_id: string;
          created_at?: string;
        };
        Update: {
          account_id?: string;
          blocked_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      admin_audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          entity_id: string | null;
          entity_type: string | null;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type?: string | null;
          id?: never;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type?: string | null;
          id?: never;
        };
        Relationships: [];
      };
      admin_email_codes: {
        Row: {
          attempts: number;
          code_hash: string;
          created_at: string;
          expires_at: string;
          id: string;
          used_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          code_hash: string;
          created_at?: string;
          expires_at: string;
          id?: string;
          used_at?: string | null;
          user_id: string;
        };
        Update: {
          attempts?: number;
          code_hash?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          used_at?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      analytics_events: {
        Row: {
          account_id: string | null;
          at: string;
          country: string | null;
          id: number;
          kind: string;
          path: string;
          title_slug: string | null;
          visitor: string;
        };
        ComputedFields: never;
        Insert: {
          account_id?: string | null;
          at?: string;
          country?: string | null;
          id?: never;
          kind: string;
          path: string;
          title_slug?: string | null;
          visitor: string;
        };
        Update: {
          account_id?: string | null;
          at?: string;
          country?: string | null;
          id?: never;
          kind?: string;
          path?: string;
          title_slug?: string | null;
          visitor?: string;
        };
        Relationships: [];
      };
      app_config: {
        Row: {
          description: string | null;
          is_public: boolean;
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          is_public?: boolean;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: NonNullable<Json>;
        };
        Update: {
          description?: string | null;
          is_public?: boolean;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Relationships: [];
      };
      artist_translations: {
        Row: {
          artist_id: string;
          bio: string | null;
          locale: string;
          name: string | null;
          source: Database["public"]["Enums"]["translation_source"];
        };
        ComputedFields: never;
        Insert: {
          artist_id: string;
          bio?: string | null;
          locale: string;
          name?: string | null;
          source?: Database["public"]["Enums"]["translation_source"];
        };
        Update: {
          artist_id?: string;
          bio?: string | null;
          locale?: string;
          name?: string | null;
          source?: Database["public"]["Enums"]["translation_source"];
        };
        Relationships: [
          {
            foreignKeyName: "artist_translations_artist_id_fkey";
            columns: ["artist_id"];
            isOneToOne: false;
            referencedRelation: "artists";
            referencedColumns: ["id"];
          },
        ];
      };
      artists: {
        Row: {
          country_code: string | null;
          created_at: string;
          id: string;
          is_demo: boolean;
          kind: string;
          name: string;
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          country_code?: string | null;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          kind?: string;
          name: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          country_code?: string | null;
          created_at?: string;
          id?: string;
          is_demo?: boolean;
          kind?: string;
          name?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artists_country_code_fkey";
            columns: ["country_code"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["code"];
          },
        ];
      };
      artwork: {
        Row: {
          artist_id: string | null;
          blurhash: string | null;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["artwork_kind"];
          locale: string | null;
          r2_key: string | null;
          title_id: string | null;
          variants: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          artist_id?: string | null;
          blurhash?: string | null;
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["artwork_kind"];
          locale?: string | null;
          r2_key?: string | null;
          title_id?: string | null;
          variants?: NonNullable<Json>;
        };
        Update: {
          artist_id?: string | null;
          blurhash?: string | null;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["artwork_kind"];
          locale?: string | null;
          r2_key?: string | null;
          title_id?: string | null;
          variants?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "artwork_artist_id_fkey";
            columns: ["artist_id"];
            isOneToOne: false;
            referencedRelation: "artists";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artwork_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      bible_references: {
        Row: {
          id: string;
          reference: string;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          reference: string;
          title_id: string;
        };
        Update: {
          id?: string;
          reference?: string;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bible_references_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      collection_items: {
        Row: {
          collection_id: string;
          sort: number;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          collection_id: string;
          sort?: number;
          title_id: string;
        };
        Update: {
          collection_id?: string;
          sort?: number;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "collection_items_collection_id_fkey";
            columns: ["collection_id"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "collection_items_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      collection_translations: {
        Row: {
          collection_id: string;
          description: string | null;
          locale: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          collection_id: string;
          description?: string | null;
          locale: string;
          name: string;
        };
        Update: {
          collection_id?: string;
          description?: string | null;
          locale?: string;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "collection_translations_collection_id_fkey";
            columns: ["collection_id"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["id"];
          },
        ];
      };
      collections: {
        Row: {
          countries: string[];
          created_at: string;
          ends_at: string | null;
          home_sort: number | null;
          id: string;
          is_demo: boolean;
          is_published: boolean;
          kind: string;
          locales: string[];
          slug: string;
          sort: number;
          starts_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          countries?: string[];
          created_at?: string;
          ends_at?: string | null;
          home_sort?: number | null;
          id?: string;
          is_demo?: boolean;
          is_published?: boolean;
          kind?: string;
          locales?: string[];
          slug: string;
          sort?: number;
          starts_at?: string | null;
        };
        Update: {
          countries?: string[];
          created_at?: string;
          ends_at?: string | null;
          home_sort?: number | null;
          id?: string;
          is_demo?: boolean;
          is_published?: boolean;
          kind?: string;
          locales?: string[];
          slug?: string;
          sort?: number;
          starts_at?: string | null;
        };
        Relationships: [];
      };
      comment_likes: {
        Row: {
          comment_id: string;
          created_at: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          comment_id: string;
          created_at?: string;
          profile_id: string;
        };
        Update: {
          comment_id?: string;
          created_at?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "comment_likes_comment_id_fkey";
            columns: ["comment_id"];
            isOneToOne: false;
            referencedRelation: "title_comments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "comment_likes_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      community_posts: {
        Row: {
          account_id: string;
          body: string;
          created_at: string;
          hidden_at: string | null;
          id: string;
          kind: string;
          profile_id: string;
          title_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          body: string;
          created_at?: string;
          hidden_at?: string | null;
          id?: string;
          kind: string;
          profile_id: string;
          title_id?: string | null;
        };
        Update: {
          account_id?: string;
          body?: string;
          created_at?: string;
          hidden_at?: string | null;
          id?: string;
          kind?: string;
          profile_id?: string;
          title_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "community_posts_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "community_posts_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      content_reports: {
        Row: {
          account_id: string;
          comment_id: string | null;
          created_at: string;
          id: string;
          post_id: string | null;
          reason: string;
          resolution: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          comment_id?: string | null;
          created_at?: string;
          id?: string;
          post_id?: string | null;
          reason: string;
          resolution?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Update: {
          account_id?: string;
          comment_id?: string | null;
          created_at?: string;
          id?: string;
          post_id?: string | null;
          reason?: string;
          resolution?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "content_reports_comment_id_fkey";
            columns: ["comment_id"];
            isOneToOne: false;
            referencedRelation: "title_comments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_reports_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "community_posts";
            referencedColumns: ["id"];
          },
        ];
      };
      countries: {
        Row: {
          code: string;
          name: string;
          region: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          name: string;
          region?: string | null;
        };
        Update: {
          code?: string;
          name?: string;
          region?: string | null;
        };
        Relationships: [];
      };
      cron_tickets: {
        Row: {
          created_at: string;
          token_hash: string;
          used_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          token_hash: string;
          used_at?: string | null;
        };
        Update: {
          created_at?: string;
          token_hash?: string;
          used_at?: string | null;
        };
        Relationships: [];
      };
      devices: {
        Row: {
          account_id: string;
          created_at: string;
          id: string;
          last_seen_at: string;
          name: string | null;
          platform: string;
          push_token: string | null;
          revoked_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at?: string;
          id?: string;
          last_seen_at?: string;
          name?: string | null;
          platform: string;
          push_token?: string | null;
          revoked_at?: string | null;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          id?: string;
          last_seen_at?: string;
          name?: string | null;
          platform?: string;
          push_token?: string | null;
          revoked_at?: string | null;
        };
        Relationships: [];
      };
      download_licences: {
        Row: {
          account_id: string;
          device_id: string;
          episode_id: string | null;
          expires_at: string;
          id: string;
          issued_at: string;
          last_synced_at: string;
          revoked_reason: string | null;
          status: string;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          device_id: string;
          episode_id?: string | null;
          expires_at: string;
          id?: string;
          issued_at?: string;
          last_synced_at?: string;
          revoked_reason?: string | null;
          status?: string;
          title_id: string;
        };
        Update: {
          account_id?: string;
          device_id?: string;
          episode_id?: string | null;
          expires_at?: string;
          id?: string;
          issued_at?: string;
          last_synced_at?: string;
          revoked_reason?: string | null;
          status?: string;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "download_licences_device_id_fkey";
            columns: ["device_id"];
            isOneToOne: false;
            referencedRelation: "devices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "download_licences_episode_id_fkey";
            columns: ["episode_id"];
            isOneToOne: false;
            referencedRelation: "episodes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "download_licences_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      encryption_keys: {
        Row: {
          created_at: string;
          key_ciphertext: string;
          key_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          key_ciphertext: string;
          key_id?: string;
        };
        Update: {
          created_at?: string;
          key_ciphertext?: string;
          key_id?: string;
        };
        Relationships: [];
      };
      episode_translations: {
        Row: {
          episode_id: string;
          locale: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source: Database["public"]["Enums"]["translation_source"];
          synopsis: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          episode_id: string;
          locale: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source?: Database["public"]["Enums"]["translation_source"];
          synopsis?: string | null;
          title: string;
        };
        Update: {
          episode_id?: string;
          locale?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source?: Database["public"]["Enums"]["translation_source"];
          synopsis?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "episode_translations_episode_id_fkey";
            columns: ["episode_id"];
            isOneToOne: false;
            referencedRelation: "episodes";
            referencedColumns: ["id"];
          },
        ];
      };
      episodes: {
        Row: {
          created_at: string;
          credits_start_s: number | null;
          duration_s: number | null;
          id: string;
          intro_end_s: number | null;
          intro_start_s: number | null;
          number: number;
          publish_at: string | null;
          publish_error: string | null;
          published_at: string | null;
          season_id: string;
          status: Database["public"]["Enums"]["content_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          credits_start_s?: number | null;
          duration_s?: number | null;
          id?: string;
          intro_end_s?: number | null;
          intro_start_s?: number | null;
          number: number;
          publish_at?: string | null;
          publish_error?: string | null;
          published_at?: string | null;
          season_id: string;
          status?: Database["public"]["Enums"]["content_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          credits_start_s?: number | null;
          duration_s?: number | null;
          id?: string;
          intro_end_s?: number | null;
          intro_start_s?: number | null;
          number?: number;
          publish_at?: string | null;
          publish_error?: string | null;
          published_at?: string | null;
          season_id?: string;
          status?: Database["public"]["Enums"]["content_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "episodes_season_id_fkey";
            columns: ["season_id"];
            isOneToOne: false;
            referencedRelation: "series_seasons";
            referencedColumns: ["id"];
          },
        ];
      };
      favorites: {
        Row: {
          artist_id: string | null;
          created_at: string;
          id: string;
          profile_id: string;
          title_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          artist_id?: string | null;
          created_at?: string;
          id?: string;
          profile_id: string;
          title_id?: string | null;
        };
        Update: {
          artist_id?: string | null;
          created_at?: string;
          id?: string;
          profile_id?: string;
          title_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "favorites_artist_id_fkey";
            columns: ["artist_id"];
            isOneToOne: false;
            referencedRelation: "artists";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "favorites_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "favorites_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      follows: {
        Row: {
          artist_id: string | null;
          created_at: string;
          profile_id: string;
          series_title_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          artist_id?: string | null;
          created_at?: string;
          profile_id: string;
          series_title_id?: string | null;
        };
        Update: {
          artist_id?: string | null;
          created_at?: string;
          profile_id?: string;
          series_title_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "follows_artist_id_fkey";
            columns: ["artist_id"];
            isOneToOne: false;
            referencedRelation: "artists";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "follows_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "follows_series_title_id_fkey";
            columns: ["series_title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      genre_translations: {
        Row: {
          genre_id: string;
          locale: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          genre_id: string;
          locale: string;
          name: string;
        };
        Update: {
          genre_id?: string;
          locale?: string;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "genre_translations_genre_id_fkey";
            columns: ["genre_id"];
            isOneToOne: false;
            referencedRelation: "genres";
            referencedColumns: ["id"];
          },
        ];
      };
      genres: {
        Row: {
          id: string;
          slug: string;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          slug: string;
          sort?: number;
        };
        Update: {
          id?: string;
          slug?: string;
          sort?: number;
        };
        Relationships: [];
      };
      gifts: {
        Row: {
          code: string;
          created_at: string;
          days: number;
          id: string;
          message: string | null;
          plan_id: string;
          purchaser_id: string | null;
          redeemed_at: string | null;
          redeemed_by: string | null;
          status: string;
          subscription_id: string | null;
          transaction_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          days: number;
          id?: string;
          message?: string | null;
          plan_id: string;
          purchaser_id?: string | null;
          redeemed_at?: string | null;
          redeemed_by?: string | null;
          status?: string;
          subscription_id?: string | null;
          transaction_id?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          days?: number;
          id?: string;
          message?: string | null;
          plan_id?: string;
          purchaser_id?: string | null;
          redeemed_at?: string | null;
          redeemed_by?: string | null;
          status?: string;
          subscription_id?: string | null;
          transaction_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "gifts_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gifts_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "gifts_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      group_seats: {
        Row: {
          claimed_at: string | null;
          created_at: string;
          id: string;
          invite_code: string;
          member_id: string | null;
          member_subscription_id: string | null;
          owner_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          claimed_at?: string | null;
          created_at?: string;
          id?: string;
          invite_code: string;
          member_id?: string | null;
          member_subscription_id?: string | null;
          owner_id: string;
          status?: string;
        };
        Update: {
          claimed_at?: string | null;
          created_at?: string;
          id?: string;
          invite_code?: string;
          member_id?: string | null;
          member_subscription_id?: string | null;
          owner_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "group_seats_member_subscription_id_fkey";
            columns: ["member_subscription_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      home_rails: {
        Row: {
          is_visible: boolean;
          key: string;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          is_visible?: boolean;
          key: string;
          sort: number;
        };
        Update: {
          is_visible?: boolean;
          key?: string;
          sort?: number;
        };
        Relationships: [];
      };
      languages: {
        Row: {
          code: string;
          dir: string;
          english_name: string;
          native_name: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          dir?: string;
          english_name: string;
          native_name: string;
        };
        Update: {
          code?: string;
          dir?: string;
          english_name?: string;
          native_name?: string;
        };
        Relationships: [];
      };
      list_items: {
        Row: {
          added_at: string;
          profile_id: string;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          profile_id: string;
          title_id: string;
        };
        Update: {
          added_at?: string;
          profile_id?: string;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "list_items_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "list_items_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      live_chat_bans: {
        Row: {
          account_id: string;
          banned_by: string | null;
          created_at: string;
          event_id: string;
          reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          banned_by?: string | null;
          created_at?: string;
          event_id: string;
          reason?: string | null;
        };
        Update: {
          account_id?: string;
          banned_by?: string | null;
          created_at?: string;
          event_id?: string;
          reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "live_chat_bans_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "live_events";
            referencedColumns: ["id"];
          },
        ];
      };
      live_chat_messages: {
        Row: {
          account_id: string | null;
          body: string;
          created_at: string;
          display_name: string;
          event_id: string;
          hidden_at: string | null;
          hidden_by: string | null;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id?: string | null;
          body: string;
          created_at?: string;
          display_name: string;
          event_id: string;
          hidden_at?: string | null;
          hidden_by?: string | null;
          id?: string;
        };
        Update: {
          account_id?: string | null;
          body?: string;
          created_at?: string;
          display_name?: string;
          event_id?: string;
          hidden_at?: string | null;
          hidden_by?: string | null;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "live_chat_messages_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "live_events";
            referencedColumns: ["id"];
          },
        ];
      };
      live_event_reminders: {
        Row: {
          account_id: string;
          created_at: string;
          event_id: string;
          notified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at?: string;
          event_id: string;
          notified_at?: string | null;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          event_id?: string;
          notified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "live_event_reminders_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "live_events";
            referencedColumns: ["id"];
          },
        ];
      };
      live_event_streams: {
        Row: {
          event_id: string;
          playback_url: string;
          provider: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          event_id: string;
          playback_url: string;
          provider?: string;
          updated_at?: string;
        };
        Update: {
          event_id?: string;
          playback_url?: string;
          provider?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "live_event_streams_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: true;
            referencedRelation: "live_events";
            referencedColumns: ["id"];
          },
        ];
      };
      live_events: {
        Row: {
          age_rating: Database["public"]["Enums"]["age_rating"];
          chat_enabled: boolean;
          created_at: string;
          created_by: string | null;
          description: string | null;
          ends_at: string | null;
          id: string;
          is_demo: boolean;
          replay_title_id: string | null;
          requirement: string;
          rights_confirmed: boolean;
          rights_holder: string | null;
          slug: string;
          starts_at: string;
          status: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          age_rating?: Database["public"]["Enums"]["age_rating"];
          chat_enabled?: boolean;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          ends_at?: string | null;
          id?: string;
          is_demo?: boolean;
          replay_title_id?: string | null;
          requirement?: string;
          rights_confirmed?: boolean;
          rights_holder?: string | null;
          slug: string;
          starts_at: string;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          age_rating?: Database["public"]["Enums"]["age_rating"];
          chat_enabled?: boolean;
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          ends_at?: string | null;
          id?: string;
          is_demo?: boolean;
          replay_title_id?: string | null;
          requirement?: string;
          rights_confirmed?: boolean;
          rights_holder?: string | null;
          slug?: string;
          starts_at?: string;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "live_events_replay_title_id_fkey";
            columns: ["replay_title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      live_sessions: {
        Row: {
          account_id: string;
          ended_at: string | null;
          event_id: string;
          id: string;
          last_heartbeat_at: string;
          profile_id: string | null;
          started_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          ended_at?: string | null;
          event_id: string;
          id?: string;
          last_heartbeat_at?: string;
          profile_id?: string | null;
          started_at?: string;
        };
        Update: {
          account_id?: string;
          ended_at?: string | null;
          event_id?: string;
          id?: string;
          last_heartbeat_at?: string;
          profile_id?: string | null;
          started_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "live_sessions_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "live_events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "live_sessions_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      login_email_codes: {
        Row: {
          attempts: number;
          code_hash: string;
          created_at: string;
          email: string;
          expires_at: string;
          id: string;
          used_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          code_hash: string;
          created_at?: string;
          email: string;
          expires_at: string;
          id?: string;
          used_at?: string | null;
        };
        Update: {
          attempts?: number;
          code_hash?: string;
          created_at?: string;
          email?: string;
          expires_at?: string;
          id?: string;
          used_at?: string | null;
        };
        Relationships: [];
      };
      notification_prefs: {
        Row: {
          account_id: string;
          category: string;
          email: boolean;
          in_app: boolean;
          push: boolean;
          quiet_hours_end: number | null;
          quiet_hours_start: number | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          category: string;
          email?: boolean;
          in_app?: boolean;
          push?: boolean;
          quiet_hours_end?: number | null;
          quiet_hours_start?: number | null;
        };
        Update: {
          account_id?: string;
          category?: string;
          email?: boolean;
          in_app?: boolean;
          push?: boolean;
          quiet_hours_end?: number | null;
          quiet_hours_start?: number | null;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          account_id: string;
          category: string;
          created_at: string;
          dedupe_key: string | null;
          delivery: NonNullable<Json>;
          id: string;
          payload: NonNullable<Json>;
          read_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          category: string;
          created_at?: string;
          dedupe_key?: string | null;
          delivery?: NonNullable<Json>;
          id?: string;
          payload?: NonNullable<Json>;
          read_at?: string | null;
        };
        Update: {
          account_id?: string;
          category?: string;
          created_at?: string;
          dedupe_key?: string | null;
          delivery?: NonNullable<Json>;
          id?: string;
          payload?: NonNullable<Json>;
          read_at?: string | null;
        };
        Relationships: [];
      };
      parental_controls: {
        Row: {
          account_id: string;
          created_at: string;
          daily_limit_min: number | null;
          failed_attempts: number;
          locked_until: string | null;
          pin_hash: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at?: string;
          daily_limit_min?: number | null;
          failed_attempts?: number;
          locked_until?: string | null;
          pin_hash: string;
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          daily_limit_min?: number | null;
          failed_attempts?: number;
          locked_until?: string | null;
          pin_hash?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      partner_submissions: {
        Row: {
          created_at: string;
          evidence_path: string | null;
          id: string;
          master_link: string | null;
          master_path: string | null;
          master_size: number | null;
          original_locale: string;
          partner_id: string;
          review_note: string | null;
          rights_holder: string;
          rights_notes: string | null;
          status: string;
          synopsis: string | null;
          title: string;
          title_id: string | null;
          type: Database["public"]["Enums"]["content_type"];
          updated_at: string;
          year: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          evidence_path?: string | null;
          id?: string;
          master_link?: string | null;
          master_path?: string | null;
          master_size?: number | null;
          original_locale?: string;
          partner_id: string;
          review_note?: string | null;
          rights_holder: string;
          rights_notes?: string | null;
          status?: string;
          synopsis?: string | null;
          title: string;
          title_id?: string | null;
          type?: Database["public"]["Enums"]["content_type"];
          updated_at?: string;
          year?: number | null;
        };
        Update: {
          created_at?: string;
          evidence_path?: string | null;
          id?: string;
          master_link?: string | null;
          master_path?: string | null;
          master_size?: number | null;
          original_locale?: string;
          partner_id?: string;
          review_note?: string | null;
          rights_holder?: string;
          rights_notes?: string | null;
          status?: string;
          synopsis?: string | null;
          title?: string;
          title_id?: string | null;
          type?: Database["public"]["Enums"]["content_type"];
          updated_at?: string;
          year?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "partner_submissions_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "partners";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "partner_submissions_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      partners: {
        Row: {
          account_id: string;
          created_at: string;
          id: string;
          name: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at?: string;
          id?: string;
          name: string;
          status?: string;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          status?: string;
        };
        Relationships: [];
      };
      payment_webhook_events: {
        Row: {
          error: string | null;
          event_id: string;
          id: string;
          payload: NonNullable<Json>;
          processed_at: string | null;
          provider: string;
          received_at: string;
        };
        ComputedFields: never;
        Insert: {
          error?: string | null;
          event_id: string;
          id?: string;
          payload: NonNullable<Json>;
          processed_at?: string | null;
          provider: string;
          received_at?: string;
        };
        Update: {
          error?: string | null;
          event_id?: string;
          id?: string;
          payload?: NonNullable<Json>;
          processed_at?: string | null;
          provider?: string;
          received_at?: string;
        };
        Relationships: [];
      };
      people: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          verified: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          verified?: boolean;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          verified?: boolean;
        };
        Relationships: [];
      };
      plan_prices: {
        Row: {
          amount_minor: number;
          country: string | null;
          created_at: string;
          currency: string;
          id: string;
          interval: string;
          is_placeholder: boolean;
          plan_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_minor: number;
          country?: string | null;
          created_at?: string;
          currency: string;
          id?: string;
          interval?: string;
          is_placeholder?: boolean;
          plan_id: string;
        };
        Update: {
          amount_minor?: number;
          country?: string | null;
          created_at?: string;
          currency?: string;
          id?: string;
          interval?: string;
          is_placeholder?: boolean;
          plan_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_prices_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      plans: {
        Row: {
          code: string;
          created_at: string;
          description: string | null;
          id: string;
          includes_kids: boolean;
          is_active: boolean;
          max_downloads: number;
          max_profiles: number;
          max_quality: string;
          max_streams: number;
          name: string;
          seats: number;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          includes_kids?: boolean;
          is_active?: boolean;
          max_downloads?: number;
          max_profiles?: number;
          max_quality?: string;
          max_streams?: number;
          name: string;
          seats?: number;
          sort?: number;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          includes_kids?: boolean;
          is_active?: boolean;
          max_downloads?: number;
          max_profiles?: number;
          max_quality?: string;
          max_streams?: number;
          name?: string;
          seats?: number;
          sort?: number;
        };
        Relationships: [];
      };
      playback_sessions: {
        Row: {
          account_id: string;
          device_id: string | null;
          ended_at: string | null;
          episode_id: string | null;
          id: string;
          last_heartbeat_at: string;
          profile_id: string;
          started_at: string;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          device_id?: string | null;
          ended_at?: string | null;
          episode_id?: string | null;
          id?: string;
          last_heartbeat_at?: string;
          profile_id: string;
          started_at?: string;
          title_id: string;
        };
        Update: {
          account_id?: string;
          device_id?: string | null;
          ended_at?: string | null;
          episode_id?: string | null;
          id?: string;
          last_heartbeat_at?: string;
          profile_id?: string;
          started_at?: string;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "playback_sessions_device_id_fkey";
            columns: ["device_id"];
            isOneToOne: false;
            referencedRelation: "devices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "playback_sessions_episode_id_fkey";
            columns: ["episode_id"];
            isOneToOne: false;
            referencedRelation: "episodes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "playback_sessions_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "playback_sessions_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      playlist_items: {
        Row: {
          playlist_id: string;
          position: number;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          playlist_id: string;
          position?: number;
          title_id: string;
        };
        Update: {
          playlist_id?: string;
          position?: number;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "playlist_items_playlist_id_fkey";
            columns: ["playlist_id"];
            isOneToOne: false;
            referencedRelation: "playlists";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "playlist_items_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      playlists: {
        Row: {
          account_id: string;
          created_at: string;
          id: string;
          name: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at?: string;
          id?: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      post_likes: {
        Row: {
          created_at: string;
          post_id: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          post_id: string;
          profile_id: string;
        };
        Update: {
          created_at?: string;
          post_id?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "community_posts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "post_likes_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          country: string | null;
          created_at: string;
          default_locale: string;
          deletion_requested_at: string | null;
          display_name: string | null;
          id: string;
          status: Database["public"]["Enums"]["account_status"];
          suspended_reason: string | null;
          timezone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          country?: string | null;
          created_at?: string;
          default_locale?: string;
          deletion_requested_at?: string | null;
          display_name?: string | null;
          id: string;
          status?: Database["public"]["Enums"]["account_status"];
          suspended_reason?: string | null;
          timezone?: string | null;
          updated_at?: string;
        };
        Update: {
          country?: string | null;
          created_at?: string;
          default_locale?: string;
          deletion_requested_at?: string | null;
          display_name?: string | null;
          id?: string;
          status?: Database["public"]["Enums"]["account_status"];
          suspended_reason?: string | null;
          timezone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      promo_codes: {
        Row: {
          amount_off_minor: number | null;
          code: string;
          created_at: string;
          created_by: string | null;
          currency: string | null;
          expires_at: string | null;
          id: string;
          is_active: boolean;
          max_redemptions: number | null;
          percent_off: number | null;
          plan_id: string | null;
          redeemed_count: number;
        };
        ComputedFields: never;
        Insert: {
          amount_off_minor?: number | null;
          code: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string | null;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean;
          max_redemptions?: number | null;
          percent_off?: number | null;
          plan_id?: string | null;
          redeemed_count?: number;
        };
        Update: {
          amount_off_minor?: number | null;
          code?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string | null;
          expires_at?: string | null;
          id?: string;
          is_active?: boolean;
          max_redemptions?: number | null;
          percent_off?: number | null;
          plan_id?: string | null;
          redeemed_count?: number;
        };
        Relationships: [
          {
            foreignKeyName: "promo_codes_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      promo_redemptions: {
        Row: {
          account_id: string;
          created_at: string;
          discount_minor: number;
          id: string;
          promo_id: string;
          transaction_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at?: string;
          discount_minor: number;
          id?: string;
          promo_id: string;
          transaction_id?: string | null;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          discount_minor?: number;
          id?: string;
          promo_id?: string;
          transaction_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "promo_redemptions_promo_id_fkey";
            columns: ["promo_id"];
            isOneToOne: false;
            referencedRelation: "promo_codes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "promo_redemptions_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      purchases: {
        Row: {
          account_id: string;
          created_at: string;
          id: string;
          title_id: string;
          transaction_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at?: string;
          id?: string;
          title_id: string;
          transaction_id?: string | null;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          id?: string;
          title_id?: string;
          transaction_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "purchases_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "purchases_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          account_id: string;
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          last_success_at: string | null;
          p256dh: string;
          user_agent: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          last_success_at?: string | null;
          p256dh: string;
          user_agent?: string | null;
        };
        Update: {
          account_id?: string;
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          last_success_at?: string | null;
          p256dh?: string;
          user_agent?: string | null;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: {
          count: number;
          key: string;
          reset_at: string;
        };
        ComputedFields: never;
        Insert: {
          count: number;
          key: string;
          reset_at: string;
        };
        Update: {
          count?: number;
          key?: string;
          reset_at?: string;
        };
        Relationships: [];
      };
      rentals: {
        Row: {
          account_id: string;
          created_at: string;
          expires_at: string;
          first_played_at: string | null;
          id: string;
          title_id: string;
          transaction_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          created_at?: string;
          expires_at: string;
          first_played_at?: string | null;
          id?: string;
          title_id: string;
          transaction_id?: string | null;
        };
        Update: {
          account_id?: string;
          created_at?: string;
          expires_at?: string;
          first_played_at?: string | null;
          id?: string;
          title_id?: string;
          transaction_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "rentals_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "rentals_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      rights_records: {
        Row: {
          allow_audio_only: boolean;
          allow_download: boolean;
          allow_kids: boolean;
          allow_stream: boolean;
          allow_trailer: boolean;
          contract_ref: string | null;
          created_at: string;
          created_by: string | null;
          ends_at: string | null;
          evidence_path: string | null;
          holder: string;
          id: string;
          notes: string | null;
          revenue_share: Json | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["rights_status"];
          territories: string[];
          territories_mode: string;
          title_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allow_audio_only?: boolean;
          allow_download?: boolean;
          allow_kids?: boolean;
          allow_stream?: boolean;
          allow_trailer?: boolean;
          contract_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          evidence_path?: string | null;
          holder: string;
          id?: string;
          notes?: string | null;
          revenue_share?: Json | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          starts_at?: string;
          status?: Database["public"]["Enums"]["rights_status"];
          territories?: string[];
          territories_mode?: string;
          title_id: string;
          updated_at?: string;
        };
        Update: {
          allow_audio_only?: boolean;
          allow_download?: boolean;
          allow_kids?: boolean;
          allow_stream?: boolean;
          allow_trailer?: boolean;
          contract_ref?: string | null;
          created_at?: string;
          created_by?: string | null;
          ends_at?: string | null;
          evidence_path?: string | null;
          holder?: string;
          id?: string;
          notes?: string | null;
          revenue_share?: Json | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          starts_at?: string;
          status?: Database["public"]["Enums"]["rights_status"];
          territories?: string[];
          territories_mode?: string;
          title_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "rights_records_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      search_misses: {
        Row: {
          created_at: string;
          id: number;
          locale: string;
          query: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: never;
          locale: string;
          query: string;
        };
        Update: {
          created_at?: string;
          id?: never;
          locale?: string;
          query?: string;
        };
        Relationships: [];
      };
      search_queries_anon: {
        Row: {
          day: string;
          id: number;
          locale: string | null;
          query: string;
          result_count: number;
        };
        ComputedFields: never;
        Insert: {
          day?: string;
          id?: never;
          locale?: string | null;
          query: string;
          result_count?: number;
        };
        Update: {
          day?: string;
          id?: never;
          locale?: string | null;
          query?: string;
          result_count?: number;
        };
        Relationships: [];
      };
      series_seasons: {
        Row: {
          created_at: string;
          id: string;
          number: number;
          series_title_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          number: number;
          series_title_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          number?: number;
          series_title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "series_seasons_series_title_id_fkey";
            columns: ["series_title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      subscriptions: {
        Row: {
          account_id: string;
          cancel_at_period_end: boolean;
          created_at: string;
          current_period_end: string;
          current_period_start: string;
          external_ref: string | null;
          id: string;
          plan_id: string;
          provider: string | null;
          status: Database["public"]["Enums"]["sub_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          cancel_at_period_end?: boolean;
          created_at?: string;
          current_period_end: string;
          current_period_start?: string;
          external_ref?: string | null;
          id?: string;
          plan_id: string;
          provider?: string | null;
          status?: Database["public"]["Enums"]["sub_status"];
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          cancel_at_period_end?: boolean;
          created_at?: string;
          current_period_end?: string;
          current_period_start?: string;
          external_ref?: string | null;
          id?: string;
          plan_id?: string;
          provider?: string | null;
          status?: Database["public"]["Enums"]["sub_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscriptions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      subtitle_tracks: {
        Row: {
          created_at: string;
          episode_id: string | null;
          id: string;
          locale: string;
          r2_key: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source: Database["public"]["Enums"]["translation_source"];
          status: Database["public"]["Enums"]["subtitle_status"];
          title_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          episode_id?: string | null;
          id?: string;
          locale: string;
          r2_key?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source?: Database["public"]["Enums"]["translation_source"];
          status?: Database["public"]["Enums"]["subtitle_status"];
          title_id?: string | null;
        };
        Update: {
          created_at?: string;
          episode_id?: string | null;
          id?: string;
          locale?: string;
          r2_key?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source?: Database["public"]["Enums"]["translation_source"];
          status?: Database["public"]["Enums"]["subtitle_status"];
          title_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "subtitle_tracks_episode_id_fkey";
            columns: ["episode_id"];
            isOneToOne: false;
            referencedRelation: "episodes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subtitle_tracks_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      support_replies: {
        Row: {
          author_id: string | null;
          body: string;
          created_at: string;
          id: string;
          is_staff: boolean;
          ticket_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          body: string;
          created_at?: string;
          id?: string;
          is_staff?: boolean;
          ticket_id: string;
        };
        Update: {
          author_id?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          is_staff?: boolean;
          ticket_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_replies_ticket_id_fkey";
            columns: ["ticket_id"];
            isOneToOne: false;
            referencedRelation: "support_tickets";
            referencedColumns: ["id"];
          },
        ];
      };
      support_tickets: {
        Row: {
          account_id: string | null;
          assigned_to: string | null;
          body: string;
          created_at: string;
          id: string;
          status: string;
          subject: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id?: string | null;
          assigned_to?: string | null;
          body: string;
          created_at?: string;
          id?: string;
          status?: string;
          subject: string;
          updated_at?: string;
        };
        Update: {
          account_id?: string | null;
          assigned_to?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          status?: string;
          subject?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      theme_translations: {
        Row: {
          locale: string;
          name: string;
          theme_id: string;
        };
        ComputedFields: never;
        Insert: {
          locale: string;
          name: string;
          theme_id: string;
        };
        Update: {
          locale?: string;
          name?: string;
          theme_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "theme_translations_theme_id_fkey";
            columns: ["theme_id"];
            isOneToOne: false;
            referencedRelation: "themes";
            referencedColumns: ["id"];
          },
        ];
      };
      themes: {
        Row: {
          id: string;
          slug: string;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          slug: string;
          sort?: number;
        };
        Update: {
          id?: string;
          slug?: string;
          sort?: number;
        };
        Relationships: [];
      };
      title_audio_tracks: {
        Row: {
          id: string;
          is_original: boolean;
          label: string | null;
          locale: string;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          is_original?: boolean;
          label?: string | null;
          locale: string;
          title_id: string;
        };
        Update: {
          id?: string;
          is_original?: boolean;
          label?: string | null;
          locale?: string;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "title_audio_tracks_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      title_comments: {
        Row: {
          account_id: string;
          body: string;
          created_at: string;
          hidden_at: string | null;
          id: string;
          profile_id: string;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          body: string;
          created_at?: string;
          hidden_at?: string | null;
          id?: string;
          profile_id: string;
          title_id: string;
        };
        Update: {
          account_id?: string;
          body?: string;
          created_at?: string;
          hidden_at?: string | null;
          id?: string;
          profile_id?: string;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "title_comments_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "title_comments_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      title_countries: {
        Row: {
          country_code: string;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          country_code: string;
          title_id: string;
        };
        Update: {
          country_code?: string;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "title_countries_country_code_fkey";
            columns: ["country_code"];
            isOneToOne: false;
            referencedRelation: "countries";
            referencedColumns: ["code"];
          },
          {
            foreignKeyName: "title_countries_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      title_credits: {
        Row: {
          artist_id: string | null;
          character: string | null;
          id: string;
          person_id: string | null;
          role: string;
          sort: number;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          artist_id?: string | null;
          character?: string | null;
          id?: string;
          person_id?: string | null;
          role: string;
          sort?: number;
          title_id: string;
        };
        Update: {
          artist_id?: string | null;
          character?: string | null;
          id?: string;
          person_id?: string | null;
          role?: string;
          sort?: number;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "title_credits_artist_id_fkey";
            columns: ["artist_id"];
            isOneToOne: false;
            referencedRelation: "artists";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "title_credits_person_id_fkey";
            columns: ["person_id"];
            isOneToOne: false;
            referencedRelation: "people";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "title_credits_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      title_genres: {
        Row: {
          genre_id: string;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          genre_id: string;
          title_id: string;
        };
        Update: {
          genre_id?: string;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "title_genres_genre_id_fkey";
            columns: ["genre_id"];
            isOneToOne: false;
            referencedRelation: "genres";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "title_genres_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      title_ratings: {
        Row: {
          profile_id: string;
          rating: number;
          title_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          profile_id: string;
          rating: number;
          title_id: string;
          updated_at?: string;
        };
        Update: {
          profile_id?: string;
          rating?: number;
          title_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "title_ratings_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "title_ratings_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      title_themes: {
        Row: {
          theme_id: string;
          title_id: string;
        };
        ComputedFields: never;
        Insert: {
          theme_id: string;
          title_id: string;
        };
        Update: {
          theme_id?: string;
          title_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "title_themes_theme_id_fkey";
            columns: ["theme_id"];
            isOneToOne: false;
            referencedRelation: "themes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "title_themes_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      title_translations: {
        Row: {
          created_at: string;
          locale: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source: Database["public"]["Enums"]["translation_source"];
          synopsis: string | null;
          tagline: string | null;
          title: string;
          title_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          locale: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source?: Database["public"]["Enums"]["translation_source"];
          synopsis?: string | null;
          tagline?: string | null;
          title: string;
          title_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          locale?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source?: Database["public"]["Enums"]["translation_source"];
          synopsis?: string | null;
          tagline?: string | null;
          title?: string;
          title_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "title_translations_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      titles: {
        Row: {
          advisories: string[];
          age_rating: Database["public"]["Enums"]["age_rating"];
          announce: boolean;
          available_from: string | null;
          available_until: string | null;
          created_at: string;
          created_by: string | null;
          deleted_at: string | null;
          drm_required: boolean;
          duration_s: number | null;
          featured_rank: number | null;
          id: string;
          is_demo: boolean;
          is_free: boolean;
          is_kids_safe: boolean;
          kids_review_status: Database["public"]["Enums"]["kids_review_status"];
          original_locale: string;
          original_title: string;
          partner_id: string | null;
          publish_at: string | null;
          publish_error: string | null;
          published_at: string | null;
          search_tsv: unknown;
          slug: string;
          status: Database["public"]["Enums"]["content_status"];
          type: Database["public"]["Enums"]["content_type"];
          updated_at: string;
          year: number | null;
        };
        ComputedFields: never;
        Insert: {
          advisories?: string[];
          age_rating?: Database["public"]["Enums"]["age_rating"];
          announce?: boolean;
          available_from?: string | null;
          available_until?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          drm_required?: boolean;
          duration_s?: number | null;
          featured_rank?: number | null;
          id?: string;
          is_demo?: boolean;
          is_free?: boolean;
          is_kids_safe?: boolean;
          kids_review_status?: Database["public"]["Enums"]["kids_review_status"];
          original_locale?: string;
          original_title: string;
          partner_id?: string | null;
          publish_at?: string | null;
          publish_error?: string | null;
          published_at?: string | null;
          search_tsv?: unknown;
          slug: string;
          status?: Database["public"]["Enums"]["content_status"];
          type: Database["public"]["Enums"]["content_type"];
          updated_at?: string;
          year?: number | null;
        };
        Update: {
          advisories?: string[];
          age_rating?: Database["public"]["Enums"]["age_rating"];
          announce?: boolean;
          available_from?: string | null;
          available_until?: string | null;
          created_at?: string;
          created_by?: string | null;
          deleted_at?: string | null;
          drm_required?: boolean;
          duration_s?: number | null;
          featured_rank?: number | null;
          id?: string;
          is_demo?: boolean;
          is_free?: boolean;
          is_kids_safe?: boolean;
          kids_review_status?: Database["public"]["Enums"]["kids_review_status"];
          original_locale?: string;
          original_title?: string;
          partner_id?: string | null;
          publish_at?: string | null;
          publish_error?: string | null;
          published_at?: string | null;
          search_tsv?: unknown;
          slug?: string;
          status?: Database["public"]["Enums"]["content_status"];
          type?: Database["public"]["Enums"]["content_type"];
          updated_at?: string;
          year?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "titles_partner_id_fkey";
            columns: ["partner_id"];
            isOneToOne: false;
            referencedRelation: "partners";
            referencedColumns: ["id"];
          },
        ];
      };
      transactions: {
        Row: {
          account_id: string | null;
          amount_minor: number;
          created_at: string;
          currency: string;
          id: string;
          idempotency_key: string;
          kind: string;
          metadata: NonNullable<Json>;
          provider: string;
          provider_reference: string | null;
          status: Database["public"]["Enums"]["tx_status"];
          subscription_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id?: string | null;
          amount_minor: number;
          created_at?: string;
          currency: string;
          id?: string;
          idempotency_key: string;
          kind?: string;
          metadata?: NonNullable<Json>;
          provider: string;
          provider_reference?: string | null;
          status?: Database["public"]["Enums"]["tx_status"];
          subscription_id?: string | null;
          updated_at?: string;
        };
        Update: {
          account_id?: string | null;
          amount_minor?: number;
          created_at?: string;
          currency?: string;
          id?: string;
          idempotency_key?: string;
          kind?: string;
          metadata?: NonNullable<Json>;
          provider?: string;
          provider_reference?: string | null;
          status?: Database["public"]["Enums"]["tx_status"];
          subscription_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transactions_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          granted_at: string;
          granted_by: string | null;
          id: string;
          revoked_at: string | null;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          granted_at?: string;
          granted_by?: string | null;
          id?: string;
          revoked_at?: string | null;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          granted_at?: string;
          granted_by?: string | null;
          id?: string;
          revoked_at?: string | null;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      video_assets: {
        Row: {
          created_at: string;
          delivery: string;
          duration_s: number | null;
          episode_id: string | null;
          error: string | null;
          id: string;
          key_id: string | null;
          kind: Database["public"]["Enums"]["video_kind"];
          provider: string;
          provider_asset_id: string | null;
          r2_prefix: string | null;
          renditions: NonNullable<Json>;
          size_bytes: number | null;
          source_filename: string | null;
          status: Database["public"]["Enums"]["video_status"];
          title_id: string | null;
          updated_at: string;
          upload_id: string | null;
          upload_parts: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          delivery?: string;
          duration_s?: number | null;
          episode_id?: string | null;
          error?: string | null;
          id?: string;
          key_id?: string | null;
          kind?: Database["public"]["Enums"]["video_kind"];
          provider?: string;
          provider_asset_id?: string | null;
          r2_prefix?: string | null;
          renditions?: NonNullable<Json>;
          size_bytes?: number | null;
          source_filename?: string | null;
          status?: Database["public"]["Enums"]["video_status"];
          title_id?: string | null;
          updated_at?: string;
          upload_id?: string | null;
          upload_parts?: NonNullable<Json>;
        };
        Update: {
          created_at?: string;
          delivery?: string;
          duration_s?: number | null;
          episode_id?: string | null;
          error?: string | null;
          id?: string;
          key_id?: string | null;
          kind?: Database["public"]["Enums"]["video_kind"];
          provider?: string;
          provider_asset_id?: string | null;
          r2_prefix?: string | null;
          renditions?: NonNullable<Json>;
          size_bytes?: number | null;
          source_filename?: string | null;
          status?: Database["public"]["Enums"]["video_status"];
          title_id?: string | null;
          updated_at?: string;
          upload_id?: string | null;
          upload_parts?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "video_assets_episode_id_fkey";
            columns: ["episode_id"];
            isOneToOne: false;
            referencedRelation: "episodes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "video_assets_key_id_fkey";
            columns: ["key_id"];
            isOneToOne: false;
            referencedRelation: "encryption_keys";
            referencedColumns: ["key_id"];
          },
          {
            foreignKeyName: "video_assets_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      video_jobs: {
        Row: {
          asset_id: string;
          attempts: number;
          created_at: string;
          error: string | null;
          id: string;
          locked_at: string | null;
          locked_by: string | null;
          logs: string;
          run_after: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          asset_id: string;
          attempts?: number;
          created_at?: string;
          error?: string | null;
          id?: string;
          locked_at?: string | null;
          locked_by?: string | null;
          logs?: string;
          run_after?: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          asset_id?: string;
          attempts?: number;
          created_at?: string;
          error?: string | null;
          id?: string;
          locked_at?: string | null;
          locked_by?: string | null;
          logs?: string;
          run_after?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "video_jobs_asset_id_fkey";
            columns: ["asset_id"];
            isOneToOne: false;
            referencedRelation: "video_assets";
            referencedColumns: ["id"];
          },
        ];
      };
      viewer_profiles: {
        Row: {
          account_id: string;
          audio_locale: string | null;
          autoplay: boolean;
          avatar: string | null;
          created_at: string;
          daily_limit_min: number | null;
          data_saver: boolean;
          guardian_confirmed_at: string | null;
          id: string;
          is_kids: boolean;
          max_age_rating: Database["public"]["Enums"]["age_rating"];
          name: string;
          subtitle_locale: string | null;
          ui_locale: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          account_id: string;
          audio_locale?: string | null;
          autoplay?: boolean;
          avatar?: string | null;
          created_at?: string;
          daily_limit_min?: number | null;
          data_saver?: boolean;
          guardian_confirmed_at?: string | null;
          id?: string;
          is_kids?: boolean;
          max_age_rating?: Database["public"]["Enums"]["age_rating"];
          name: string;
          subtitle_locale?: string | null;
          ui_locale?: string;
          updated_at?: string;
        };
        Update: {
          account_id?: string;
          audio_locale?: string | null;
          autoplay?: boolean;
          avatar?: string | null;
          created_at?: string;
          daily_limit_min?: number | null;
          data_saver?: boolean;
          guardian_confirmed_at?: string | null;
          id?: string;
          is_kids?: boolean;
          max_age_rating?: Database["public"]["Enums"]["age_rating"];
          name?: string;
          subtitle_locale?: string | null;
          ui_locale?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      voucher_batches: {
        Row: {
          created_at: string;
          created_by: string | null;
          currency: string | null;
          distributor: string | null;
          duration_days: number;
          expires_at: string | null;
          id: string;
          is_dev: boolean;
          name: string;
          plan_id: string;
          price_minor: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          currency?: string | null;
          distributor?: string | null;
          duration_days: number;
          expires_at?: string | null;
          id?: string;
          is_dev?: boolean;
          name: string;
          plan_id: string;
          price_minor?: number | null;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          currency?: string | null;
          distributor?: string | null;
          duration_days?: number;
          expires_at?: string | null;
          id?: string;
          is_dev?: boolean;
          name?: string;
          plan_id?: string;
          price_minor?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "voucher_batches_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "plans";
            referencedColumns: ["id"];
          },
        ];
      };
      vouchers: {
        Row: {
          batch_id: string;
          code_hash: string;
          created_at: string;
          id: string;
          redeemed_at: string | null;
          redeemed_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          batch_id: string;
          code_hash: string;
          created_at?: string;
          id?: string;
          redeemed_at?: string | null;
          redeemed_by?: string | null;
        };
        Update: {
          batch_id?: string;
          code_hash?: string;
          created_at?: string;
          id?: string;
          redeemed_at?: string | null;
          redeemed_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "vouchers_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "voucher_batches";
            referencedColumns: ["id"];
          },
        ];
      };
      watch_history: {
        Row: {
          episode_id: string | null;
          id: number;
          profile_id: string;
          seconds_watched: number;
          title_id: string;
          watched_at: string;
        };
        ComputedFields: never;
        Insert: {
          episode_id?: string | null;
          id?: never;
          profile_id: string;
          seconds_watched?: number;
          title_id: string;
          watched_at?: string;
        };
        Update: {
          episode_id?: string | null;
          id?: never;
          profile_id?: string;
          seconds_watched?: number;
          title_id?: string;
          watched_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "watch_history_episode_id_fkey";
            columns: ["episode_id"];
            isOneToOne: false;
            referencedRelation: "episodes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "watch_history_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "watch_history_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
      watch_progress: {
        Row: {
          completed: boolean;
          duration_s: number | null;
          episode_id: string | null;
          episode_key: string | null;
          id: string;
          position_s: number;
          profile_id: string;
          title_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          completed?: boolean;
          duration_s?: number | null;
          episode_id?: string | null;
          episode_key?: never;
          id?: string;
          position_s?: number;
          profile_id: string;
          title_id: string;
          updated_at?: string;
        };
        Update: {
          completed?: boolean;
          duration_s?: number | null;
          episode_id?: string | null;
          episode_key?: never;
          id?: string;
          position_s?: number;
          profile_id?: string;
          title_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "watch_progress_episode_id_fkey";
            columns: ["episode_id"];
            isOneToOne: false;
            referencedRelation: "episodes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "watch_progress_profile_id_fkey";
            columns: ["profile_id"];
            isOneToOne: false;
            referencedRelation: "viewer_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "watch_progress_title_id_fkey";
            columns: ["title_id"];
            isOneToOne: false;
            referencedRelation: "titles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_daily: {
        Args: { p_days?: number };
        Returns: {
          day: string;
          plays: number;
          signups: number;
        }[];
      };
      admin_engagement: { Args: { p_days?: number }; Returns: Json };
      admin_overview: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_report: { Args: { p_days?: number }; Returns: Json };
      admin_traffic: { Args: { p_days?: number }; Returns: Json };
      also_watched: {
        Args: { p_min?: number; p_title: string };
        Returns: {
          title_id: string;
          viewers: number;
        }[];
      };
      assert_dual_control: { Args: { p_title_id: string }; Returns: undefined };
      auth_user_state: {
        Args: { p_email: string };
        Returns: {
          confirmed: boolean;
          id: string;
        }[];
      };
      billing_maintenance: { Args: { p_grace_days?: number }; Returns: Json };
      block_author: { Args: { p_id: string; p_kind: string }; Returns: string };
      call_app_maintenance: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      check_login_code: {
        Args: { p_email: string; p_hash: string };
        Returns: string;
      };
      claim_group_seat: {
        Args: { p_account: string; p_code: string };
        Returns: string;
      };
      claim_next_video_job: {
        Args: { p_worker_id: string };
        Returns: {
          asset_id: string;
          attempts: number;
          created_at: string;
          error: string | null;
          id: string;
          locked_at: string | null;
          locked_by: string | null;
          logs: string;
          run_after: string;
          status: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "video_jobs";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      clear_my_blocks: { Args: Record<PropertyKey, never>; Returns: undefined };
      close_transaction: {
        Args: {
          p_status: Database["public"]["Enums"]["tx_status"];
          p_tx: string;
        };
        Returns: boolean;
      };
      coming_soon: {
        Args: { p_limit?: number };
        Returns: {
          age_rating: string;
          is_demo: boolean;
          kids_approved: boolean;
          original_locale: string;
          original_title: string;
          poster: Json;
          publish_at: string;
          slug: string;
          translations: Json;
          type: string;
        }[];
      };
      community_feed: {
        Args: { p_kind?: string; p_limit?: number; p_profile?: string };
        Returns: {
          avatar: string;
          body: string;
          created_at: string;
          id: string;
          kind: string;
          liked: boolean;
          likes: number;
          mine: boolean;
          name: string;
          title_name: string;
          title_slug: string;
        }[];
      };
      community_recent_comments: {
        Args: { p_limit?: number };
        Returns: {
          avatar: string;
          body: string;
          created_at: string;
          id: string;
          name: string;
          title_name: string;
          title_slug: string;
        }[];
      };
      create_group_seat: { Args: { p_owner: string }; Returns: string };
      create_login_code: {
        Args: { p_email: string; p_expires: string; p_hash: string };
        Returns: string;
      };
      downloadable_titles: {
        Args: Record<PropertyKey, never>;
        Returns: string[];
      };
      explore_facets: { Args: { p_demo?: boolean }; Returns: Json };
      fulfil_transaction: {
        Args: { p_provider_ref?: string; p_tx: string };
        Returns: boolean;
      };
      grant_subscription: {
        Args: {
          p_account: string;
          p_days: number;
          p_plan: string;
          p_provider: string;
          p_ref: string;
        };
        Returns: string;
      };
      has_any_role: {
        Args: { roles: Database["public"]["Enums"]["app_role"][] };
        Returns: boolean;
      };
      has_role: {
        Args: { r: Database["public"]["Enums"]["app_role"] };
        Returns: boolean;
      };
      is_catalog_staff: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_catalog_writer: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_partner_staff: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_translator_staff: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      log_admin_action: {
        Args: {
          p_action: string;
          p_details?: Json;
          p_entity_id?: string;
          p_entity_type?: string;
        };
        Returns: undefined;
      };
      moderate_content: {
        Args: { p_decision: string; p_id: string; p_kind: string };
        Returns: undefined;
      };
      moderation_queue: {
        Args: Record<PropertyKey, never>;
        Returns: {
          body: string;
          context: string;
          created_at: string;
          hidden: boolean;
          id: string;
          kind: string;
          last_report: string;
          name: string;
          reasons: string[];
          reports: number;
        }[];
      };
      my_block_count: { Args: Record<PropertyKey, never>; Returns: number };
      notify_new_title: { Args: { p_title_id: string }; Returns: number };
      override_dual_control: {
        Args: { p_reason: string; p_title_id: string };
        Returns: undefined;
      };
      owner_group_sub: {
        Args: { p_owner: string };
        Returns: {
          account_id: string;
          cancel_at_period_end: boolean;
          created_at: string;
          current_period_end: string;
          current_period_start: string;
          external_ref: string | null;
          id: string;
          plan_id: string;
          provider: string | null;
          status: Database["public"]["Enums"]["sub_status"];
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "subscriptions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      owns_partner: { Args: { p_partner: string }; Returns: boolean };
      owns_profile: { Args: { pid: string }; Returns: boolean };
      partner_stats: {
        Args: { p_partner: string };
        Returns: {
          slug: string;
          title_id: string;
          views: number;
          watch_seconds: number;
        }[];
      };
      partner_stats_daily: {
        Args: { p_days?: number; p_partner: string };
        Returns: {
          day: string;
          views: number;
          watch_seconds: number;
        }[];
      };
      partner_stats_titles: {
        Args: { p_days?: number; p_partner: string };
        Returns: {
          slug: string;
          status: string;
          title: string;
          title_id: string;
          viewers: number;
          views: number;
          watch_seconds: number;
        }[];
      };
      popular_in_country: {
        Args: { p_country: string; p_days?: number; p_limit?: number };
        Returns: {
          hits: number;
          title_slug: string;
          visitors: number;
        }[];
      };
      popular_titles: {
        Args: { p_days?: number; p_min_viewers?: number };
        Returns: {
          title_id: string;
          viewers: number;
        }[];
      };
      profile_screen_seconds: { Args: { p_profile: string }; Returns: number };
      publish_due: { Args: Record<PropertyKey, never>; Returns: Json };
      quote_promo: {
        Args: {
          p_account: string;
          p_amount: number;
          p_code: string;
          p_currency: string;
          p_plan: string;
        };
        Returns: {
          discount_minor: number;
          promo_id: string;
        }[];
      };
      rate_limit_hit: {
        Args: { p_key: string; p_limit: number; p_window_ms: number };
        Returns: {
          ok: boolean;
          retry_after_s: number;
        }[];
      };
      redeem_gift: {
        Args: { p_account: string; p_code: string };
        Returns: string;
      };
      redeem_voucher: {
        Args: { p_account: string; p_code_hash: string };
        Returns: string;
      };
      refresh_title_search: { Args: { tid: string }; Returns: undefined };
      refund_transaction: {
        Args: { p_actor: string; p_reason: string; p_tx: string };
        Returns: boolean;
      };
      report_content: {
        Args: { p_id: string; p_kind: string; p_reason: string };
        Returns: string;
      };
      review_kids_title: {
        Args: { p_decision: string; p_notes?: string; p_title_id: string };
        Returns: undefined;
      };
      revoke_group_seat: {
        Args: { p_owner: string; p_seat: string };
        Returns: boolean;
      };
      run_maintenance: { Args: Record<PropertyKey, never>; Returns: Json };
      search_catalog: {
        Args: {
          lim?: number;
          loc?: string;
          max_age?: Database["public"]["Enums"]["age_rating"];
          q: string;
        };
        Returns: {
          age_rating: Database["public"]["Enums"]["age_rating"];
          id: string;
          is_demo: boolean;
          is_free: boolean;
          is_kids_safe: boolean;
          score: number;
          slug: string;
          tagline: string;
          title: string;
          type: Database["public"]["Enums"]["content_type"];
          year: number;
        }[];
      };
      security_audit: {
        Args: Record<PropertyKey, never>;
        Returns: {
          issue: string;
          relation: string;
        }[];
      };
      sync_group_seats: { Args: Record<PropertyKey, never>; Returns: number };
      title_comments_list: {
        Args: { p_limit?: number; p_profile?: string; p_title: string };
        Returns: {
          avatar: string;
          body: string;
          created_at: string;
          id: string;
          liked: boolean;
          likes: number;
          mine: boolean;
          name: string;
        }[];
      };
      title_has_valid_rights: { Args: { p_title_id: string }; Returns: boolean };
      title_visible: { Args: { tid: string }; Returns: boolean };
      use_cron_ticket: { Args: { p_token: string }; Returns: boolean };
    };
    Enums: {
      access_action: "view_metadata" | "stream" | "download" | "trailer" | "audio_only";
      access_requirement: "free" | "plan" | "rental" | "purchase";
      account_status: "active" | "suspended";
      age_rating: "all" | "7" | "10" | "13" | "16";
      app_role:
        | "super_admin"
        | "content_admin"
        | "rights_manager"
        | "kids_reviewer"
        | "translator"
        | "support_agent"
        | "finance"
        | "analyst"
        | "partner";
      artwork_kind: "poster" | "backdrop" | "logo" | "thumb" | "kids_tile";
      content_status:
        "draft" | "in_review" | "scheduled" | "published" | "unpublished" | "archived";
      content_type:
        | "film"
        | "series"
        | "music_video"
        | "kids_film"
        | "kids_series"
        | "documentary"
        | "teaching"
        | "short"
        | "trailer";
      kids_review_status: "none" | "pending" | "approved" | "rejected";
      rights_status: "pending" | "approved" | "blocked" | "expired";
      sub_status: "active" | "grace" | "expired" | "cancelled";
      subtitle_status: "draft_machine" | "in_review" | "approved" | "rejected";
      translation_source: "original" | "human" | "machine";
      tx_status:
        "pending" | "succeeded" | "failed" | "cancelled" | "refunded" | "disputed" | "expired";
      video_kind: "main" | "trailer" | "audio_only" | "offline_mp4";
      video_status: "awaiting_upload" | "uploading" | "queued" | "processing" | "ready" | "failed";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      access_action: ["view_metadata", "stream", "download", "trailer", "audio_only"],
      access_requirement: ["free", "plan", "rental", "purchase"],
      account_status: ["active", "suspended"],
      age_rating: ["all", "7", "10", "13", "16"],
      app_role: [
        "super_admin",
        "content_admin",
        "rights_manager",
        "kids_reviewer",
        "translator",
        "support_agent",
        "finance",
        "analyst",
        "partner",
      ],
      artwork_kind: ["poster", "backdrop", "logo", "thumb", "kids_tile"],
      content_status: ["draft", "in_review", "scheduled", "published", "unpublished", "archived"],
      content_type: [
        "film",
        "series",
        "music_video",
        "kids_film",
        "kids_series",
        "documentary",
        "teaching",
        "short",
        "trailer",
      ],
      kids_review_status: ["none", "pending", "approved", "rejected"],
      rights_status: ["pending", "approved", "blocked", "expired"],
      sub_status: ["active", "grace", "expired", "cancelled"],
      subtitle_status: ["draft_machine", "in_review", "approved", "rejected"],
      translation_source: ["original", "human", "machine"],
      tx_status: ["pending", "succeeded", "failed", "cancelled", "refunded", "disputed", "expired"],
      video_kind: ["main", "trailer", "audio_only", "offline_mp4"],
      video_status: ["awaiting_upload", "uploading", "queued", "processing", "ready", "failed"],
    },
  },
} as const;
