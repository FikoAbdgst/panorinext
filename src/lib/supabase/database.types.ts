import type { FrameSlot } from "../frames/types";

export type { FrameSlot };

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type TransactionStatus = "pending" | "approved" | "rejected";
export type PaymentMethod = "bank_transfer" | "qris";
export type FrameAccessType = "free" | "premium";
export type PrintOrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "shipped"
  | "completed"
  | "cancelled";
export type PrintFulfillment = "pickup" | "delivery";
export type PrintPaymentMethod = "bank_transfer" | "qris";

export type Database = {
  public: {
    Tables: {
      admins: {
        Row: {
          id: string;
          name: string;
          email: string;
          created_at: string;
        };
        Insert: {
          id: string;
          name: string;
          email: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          email?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: {
          id: number;
          name: string;
          icon: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          name: string;
          icon?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          icon?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      frames: {
        Row: {
          id: number;
          name: string;
          slug: string;
          image_path: string | null;
          description: string | null;
          price: number;
          access_type: FrameAccessType;
          used: number;
          width: number;
          height: number;
          slots: FrameSlot[];
          category_id: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          name: string;
          slug: string;
          image_path?: string | null;
          description?: string | null;
          price?: number;
          access_type?: FrameAccessType;
          used?: number;
          width: number;
          height: number;
          slots?: FrameSlot[];
          category_id?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          slug?: string;
          image_path?: string | null;
          description?: string | null;
          price?: number;
          access_type?: FrameAccessType;
          used?: number;
          width?: number;
          height?: number;
          slots?: FrameSlot[];
          category_id?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "frames_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      flipbook_frames: {
        Row: {
          id: number;
          name: string;
          slug: string;
          image_path: string | null;
          width: number;
          height: number;
          slots: FrameSlot[];
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          name: string;
          slug: string;
          image_path?: string | null;
          width?: number;
          height?: number;
          slots?: FrameSlot[];
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          slug?: string;
          image_path?: string | null;
          width?: number;
          height?: number;
          slots?: FrameSlot[];
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      flipbook_frame_assets: {
        Row: {
          id: number;
          frame_id: number;
          kind: "cover" | "page" | "back";
          page_index: number;
          image_path: string;
          width: number;
          height: number;
          slots: FrameSlot[];
          cutouts: FrameSlot[];
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          frame_id: number;
          kind: "cover" | "page" | "back";
          page_index?: number;
          image_path: string;
          width?: number;
          height?: number;
          slots?: FrameSlot[];
          cutouts?: FrameSlot[];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          frame_id?: number;
          kind?: "cover" | "page" | "back";
          page_index?: number;
          image_path?: string;
          width?: number;
          height?: number;
          slots?: FrameSlot[];
          cutouts?: FrameSlot[];
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flipbook_frame_assets_frame_id_fkey";
            columns: ["frame_id"];
            isOneToOne: false;
            referencedRelation: "flipbook_frames";
            referencedColumns: ["id"];
          },
        ];
      };
      flipbook_covers: {
        Row: {
          kind: "cover" | "back";
          image_path: string | null;
          use_photo: boolean;
          is_active: boolean;
          updated_at: string;
        };
        Insert: {
          kind: "cover" | "back";
          image_path?: string | null;
          use_photo?: boolean;
          is_active?: boolean;
          updated_at?: string;
        };
        Update: {
          kind?: "cover" | "back";
          image_path?: string | null;
          use_photo?: boolean;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      packs: {
        Row: {
          id: number;
          name: string;
          slug: string;
          description: string | null;
          price: number;
          duration_days: number;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          name: string;
          slug: string;
          description?: string | null;
          price?: number;
          duration_days?: number;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          slug?: string;
          description?: string | null;
          price?: number;
          duration_days?: number;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      pack_frames: {
        Row: {
          pack_id: number;
          frame_id: number;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          pack_id: number;
          frame_id: number;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          pack_id?: number;
          frame_id?: number;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pack_frames_pack_id_fkey";
            columns: ["pack_id"];
            isOneToOne: false;
            referencedRelation: "packs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pack_frames_frame_id_fkey";
            columns: ["frame_id"];
            isOneToOne: false;
            referencedRelation: "frames";
            referencedColumns: ["id"];
          },
        ];
      };
      transaction_frames: {
        Row: {
          transaction_id: number;
          frame_id: number;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          transaction_id: number;
          frame_id: number;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          transaction_id?: number;
          frame_id?: number;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transaction_frames_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transaction_frames_frame_id_fkey";
            columns: ["frame_id"];
            isOneToOne: false;
            referencedRelation: "frames";
            referencedColumns: ["id"];
          },
        ];
      };
      testimonials: {
        Row: {
          id: number;
          rating: number;
          emoji: string | null;
          name: string | null;
          message: string | null;
          caption: string | null;
          frame_id: number | null;
          photo_path: string | null;
          photo_consent: boolean;
          is_featured: boolean;
          source: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          rating: number;
          emoji?: string | null;
          name?: string | null;
          message?: string | null;
          caption?: string | null;
          frame_id?: number | null;
          photo_path?: string | null;
          photo_consent?: boolean;
          is_featured?: boolean;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          rating?: number;
          emoji?: string | null;
          name?: string | null;
          message?: string | null;
          caption?: string | null;
          frame_id?: number | null;
          photo_path?: string | null;
          photo_consent?: boolean;
          is_featured?: boolean;
          source?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "testimonials_frame_id_fkey";
            columns: ["frame_id"];
            isOneToOne: false;
            referencedRelation: "frames";
            referencedColumns: ["id"];
          },
        ];
      };
      premium_access: {
        Row: {
          id: number;
          transaction_id: number | null;
          pack_id: number;
          code: string;
          customer_name: string | null;
          whatsapp_number: string | null;
          duration_days: number | null;
          first_used_at: string | null;
          expires_at: string | null;
          session_token: string | null;
          revoked_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          transaction_id?: number | null;
          pack_id: number;
          code: string;
          customer_name?: string | null;
          whatsapp_number?: string | null;
          duration_days?: number | null;
          first_used_at?: string | null;
          expires_at?: string | null;
          session_token?: string | null;
          revoked_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          transaction_id?: number | null;
          pack_id?: number;
          code?: string;
          customer_name?: string | null;
          whatsapp_number?: string | null;
          duration_days?: number | null;
          first_used_at?: string | null;
          expires_at?: string | null;
          session_token?: string | null;
          revoked_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "premium_access_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: true;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "premium_access_pack_id_fkey";
            columns: ["pack_id"];
            isOneToOne: false;
            referencedRelation: "packs";
            referencedColumns: ["id"];
          },
        ];
      };
      premium_access_frames: {
        Row: {
          access_id: number;
          frame_id: number;
          sort_order: number;
          created_at: string;
        };
        Insert: {
          access_id: number;
          frame_id: number;
          sort_order?: number;
          created_at?: string;
        };
        Update: {
          access_id?: number;
          frame_id?: number;
          sort_order?: number;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "premium_access_frames_access_id_fkey";
            columns: ["access_id"];
            isOneToOne: false;
            referencedRelation: "premium_access";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "premium_access_frames_frame_id_fkey";
            columns: ["frame_id"];
            isOneToOne: false;
            referencedRelation: "frames";
            referencedColumns: ["id"];
          },
        ];
      };
      transactions: {
        Row: {
          id: number;
          order_id: string;
          frame_id: number | null;
          pack_id: number | null;
          customer_name: string;
          whatsapp_number: string | null;
          payment_method: PaymentMethod;
          amount: number;
          duration_days: number;
          payment_proof: string | null;
          status: TransactionStatus;
          approved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          // order_id & amount diisi otomatis oleh trigger set_transaction_defaults.
          order_id?: string;
          frame_id?: number | null;
          pack_id?: number | null;
          customer_name: string;
          whatsapp_number?: string | null;
          payment_method: PaymentMethod;
          amount?: number;
          duration_days?: number;
          payment_proof?: string | null;
          status?: TransactionStatus;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          order_id?: string;
          frame_id?: number | null;
          pack_id?: number | null;
          customer_name?: string;
          whatsapp_number?: string | null;
          payment_method?: PaymentMethod;
          amount?: number;
          duration_days?: number;
          payment_proof?: string | null;
          status?: TransactionStatus;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transactions_frame_id_fkey";
            columns: ["frame_id"];
            isOneToOne: false;
            referencedRelation: "frames";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_pack_id_fkey";
            columns: ["pack_id"];
            isOneToOne: false;
            referencedRelation: "packs";
            referencedColumns: ["id"];
          },
        ];
      };
      stickers: {
        Row: {
          id: number;
          name: string;
          kind: "image";
          glyph: string | null;
          image_path: string;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          name: string;
          kind?: "image";
          glyph?: string | null;
          image_path: string;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          kind?: "image";
          glyph?: string | null;
          image_path?: string;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      pose_references: {
        Row: {
          id: number;
          title: string;
          category: string | null;
          image_path: string;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          title: string;
          category?: string | null;
          image_path: string;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          title?: string;
          category?: string | null;
          image_path?: string;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      booth_backgrounds: {
        Row: {
          id: number;
          name: string;
          image_path: string;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          name: string;
          image_path: string;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          image_path?: string;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      app_settings: {
        Row: {
          id: boolean;
          ewallet_name: string;
          ewallet_number: string;
          qris_image_path: string | null;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          ewallet_name?: string;
          ewallet_number?: string;
          qris_image_path?: string | null;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          ewallet_name?: string;
          ewallet_number?: string;
          qris_image_path?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      print_products: {
        Row: {
          id: number;
          name: string;
          description: string | null;
          price: number;
          min_qty: number;
          max_qty: number;
          is_active: boolean;
          sort_order: number;
          image_path: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          name: string;
          description?: string | null;
          price: number;
          min_qty?: number;
          max_qty?: number;
          is_active?: boolean;
          sort_order?: number;
          image_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          name?: string;
          description?: string | null;
          price?: number;
          min_qty?: number;
          max_qty?: number;
          is_active?: boolean;
          sort_order?: number;
          image_path?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      print_shipping_zones: {
        Row: {
          id: number;
          label: string;
          min_km: number;
          max_km: number;
          price: number;
          is_active: boolean;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          label: string;
          min_km: number;
          max_km: number;
          price: number;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          label?: string;
          min_km?: number;
          max_km?: number;
          price?: number;
          is_active?: boolean;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      print_settings: {
        Row: {
          id: boolean;
          studio_name: string;
          studio_address: string;
          studio_lat: number;
          studio_lng: number;
          pickup_enabled: boolean;
          delivery_enabled: boolean;
          max_delivery_km: number;
          quote_ttl_minutes: number;
          address_policy: string;
          admin_whatsapp: string | null;
          ewallet_number: string;
          ewallet_name: string;
          qris_image_url: string;
          updated_at: string;
        };
        Insert: {
          id?: boolean;
          studio_name?: string;
          studio_address?: string;
          studio_lat?: number;
          studio_lng?: number;
          pickup_enabled?: boolean;
          delivery_enabled?: boolean;
          max_delivery_km?: number;
          quote_ttl_minutes?: number;
          address_policy?: string;
          admin_whatsapp?: string | null;
          ewallet_number?: string;
          ewallet_name?: string;
          qris_image_url?: string;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          studio_name?: string;
          studio_address?: string;
          studio_lat?: number;
          studio_lng?: number;
          pickup_enabled?: boolean;
          delivery_enabled?: boolean;
          max_delivery_km?: number;
          quote_ttl_minutes?: number;
          address_policy?: string;
          admin_whatsapp?: string | null;
          ewallet_number?: string;
          ewallet_name?: string;
          qris_image_url?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      live_rooms: {
        Row: {
          id: string;
          code: string;
          host_token_hash: string;
          frame_id: number | null;
          created_at: string;
          updated_at: string;
          expires_at: string;
          completed_at: string | null;
          result_token: string | null;
          guest_token_hash: string | null;
          guest_claimed_at: string | null;
        };
        Insert: {
          id?: string;
          code: string;
          host_token_hash: string;
          frame_id?: number | null;
          created_at?: string;
          updated_at?: string;
          expires_at?: string;
          completed_at?: string | null;
          result_token?: string | null;
          guest_token_hash?: string | null;
          guest_claimed_at?: string | null;
        };
        Update: {
          id?: string;
          code?: string;
          host_token_hash?: string;
          frame_id?: number | null;
          created_at?: string;
          updated_at?: string;
          expires_at?: string;
          completed_at?: string | null;
          result_token?: string | null;
          guest_token_hash?: string | null;
          guest_claimed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "live_rooms_frame_id_fkey";
            columns: ["frame_id"];
            isOneToOne: false;
            referencedRelation: "frames";
            referencedColumns: ["id"];
          },
        ];
      };
      live_results: {
        Row: {
          id: string;
          token: string;
          room_code: string;
          frame_id: number | null;
          frame_name: string;
          image_path: string;
          width: number;
          height: number;
          created_at: string;
          expires_at: string;
        };
        Insert: {
          id?: string;
          token: string;
          room_code: string;
          frame_id?: number | null;
          frame_name: string;
          image_path: string;
          width: number;
          height: number;
          created_at?: string;
          expires_at?: string;
        };
        Update: {
          id?: string;
          token?: string;
          room_code?: string;
          frame_id?: number | null;
          frame_name?: string;
          image_path?: string;
          width?: number;
          height?: number;
          created_at?: string;
          expires_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "live_results_frame_id_fkey";
            columns: ["frame_id"];
            isOneToOne: false;
            referencedRelation: "frames";
            referencedColumns: ["id"];
          },
        ];
      };
      print_orders: {
        Row: {
          id: number;
          order_id: string;
          status: PrintOrderStatus;
          product_id: number | null;
          product_name: string;
          quantity: number;
          unit_price: number;
          subtotal: number;
          fulfillment: PrintFulfillment;
          customer_name: string;
          whatsapp_number: string;
          address: string | null;
          address_note: string | null;
          latitude: number | null;
          longitude: number | null;
          distance_km: number | null;
          zone_id: number | null;
          zone_label: string | null;
          shipping_cost: number;
          total_amount: number;
          photo_path: string;
          payment_method: PrintPaymentMethod;
          payment_proof: string | null;
          admin_note: string | null;
          tracking_number: string | null;
          address_confirmed_at: string | null;
          reviewed_at: string | null;
          shipped_at: string | null;
          completed_at: string | null;
          cancelled_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: number;
          order_id?: string;
          status?: PrintOrderStatus;
          product_id?: number | null;
          product_name: string;
          quantity: number;
          unit_price: number;
          subtotal: number;
          fulfillment: PrintFulfillment;
          customer_name: string;
          whatsapp_number: string;
          address?: string | null;
          address_note?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          distance_km?: number | null;
          zone_id?: number | null;
          zone_label?: string | null;
          shipping_cost?: number;
          total_amount: number;
          photo_path: string;
          payment_method: PrintPaymentMethod;
          payment_proof?: string | null;
          admin_note?: string | null;
          tracking_number?: string | null;
          address_confirmed_at?: string | null;
          reviewed_at?: string | null;
          shipped_at?: string | null;
          completed_at?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: number;
          order_id?: string;
          status?: PrintOrderStatus;
          product_id?: number | null;
          product_name?: string;
          quantity?: number;
          unit_price?: number;
          subtotal?: number;
          fulfillment?: PrintFulfillment;
          customer_name?: string;
          whatsapp_number?: string;
          address?: string | null;
          address_note?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          distance_km?: number | null;
          zone_id?: number | null;
          zone_label?: string | null;
          shipping_cost?: number;
          total_amount?: number;
          photo_path?: string;
          payment_method?: PrintPaymentMethod;
          payment_proof?: string | null;
          admin_note?: string | null;
          tracking_number?: string | null;
          address_confirmed_at?: string | null;
          reviewed_at?: string | null;
          shipped_at?: string | null;
          completed_at?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "print_orders_product_id_fkey";
            columns: ["product_id"];
            isOneToOne: false;
            referencedRelation: "print_products";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "print_orders_zone_id_fkey";
            columns: ["zone_id"];
            isOneToOne: false;
            referencedRelation: "print_shipping_zones";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      increment_frame_used: {
        Args: { p_frame_id: number };
        Returns: undefined;
      };
      get_transaction_status: {
        Args: { p_order_id: string };
        Returns: TransactionStatus | null;
      };
      approve_transaction_with_code: {
        Args: { p_transaction_id: number };
        Returns: {
          access_id: number;
          room_code: string;
          pack_id: number;
          pack_name: string;
          first_used_at: string | null;
          expires_at: string | null;
          revoked_at: string | null;
        }[];
      };
      redeem_premium_code: {
        Args: { p_code: string };
        Returns: {
          access_id: number;
          pack_id: number;
          pack_name: string;
          room_code: string;
          first_used_at: string;
          expires_at: string;
          session_token: string;
        }[];
      };
      generate_premium_code: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
    };
    Enums: {
      transaction_status: TransactionStatus;
      frame_access_type: FrameAccessType;
      print_order_status: PrintOrderStatus;
      print_fulfillment: PrintFulfillment;
      print_payment_method: PrintPaymentMethod;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
