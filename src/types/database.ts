// Tipos de la base de datos con la misma forma que genera
// `npx supabase gen types typescript --project-id <id> > src/types/database.ts`.
// Regenera este archivo cuando cambie el esquema.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "13";
  };
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          currency: string;
          timezone: string;
          payday: number;
          needs_pct: number;
          wants_pct: number;
          savings_pct: number;
          alert_threshold_pct: number;
          created_at: string;
        };
        Insert: {
          id: string;
          currency?: string;
          timezone?: string;
          payday?: number;
          needs_pct?: number;
          wants_pct?: number;
          savings_pct?: number;
          alert_threshold_pct?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
        Relationships: [];
      };
      accounts: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          type: Database["public"]["Enums"]["account_type"];
          initial_balance: number;
          credit_limit: number | null;
          is_archived: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          type: Database["public"]["Enums"]["account_type"];
          initial_balance?: number;
          credit_limit?: number | null;
          is_archived?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["accounts"]["Insert"]>;
        Relationships: [];
      };
      categories: {
        Row: {
          id: string;
          user_id: string;
          parent_id: string | null;
          name: string;
          kind: Database["public"]["Enums"]["transaction_kind"];
          bucket: Database["public"]["Enums"]["rule_bucket"] | null;
          target_pct: number | null;
          color: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          parent_id?: string | null;
          name: string;
          kind: Database["public"]["Enums"]["transaction_kind"];
          bucket?: Database["public"]["Enums"]["rule_bucket"] | null;
          target_pct?: number | null;
          color?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["categories"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "categories_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          account_id: string;
          category_id: string;
          kind: Database["public"]["Enums"]["transaction_kind"];
          amount: number;
          occurred_on: string;
          description: string | null;
          plan_id: string | null;
          installment_no: number | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          account_id: string;
          category_id: string;
          plan_id?: string | null;
          installment_no?: number | null;
          // Lo fija un trigger a partir de la categoría.
          kind?: Database["public"]["Enums"]["transaction_kind"];
          amount: number;
          occurred_on?: string;
          description?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["transactions"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey";
            columns: ["account_id"];
            isOneToOne: false;
            referencedRelation: "accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "transactions_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      installment_plans: {
        Row: {
          id: string;
          user_id: string;
          account_id: string;
          category_id: string;
          description: string;
          total_amount: number;
          installments: number;
          first_on: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          account_id: string;
          category_id: string;
          description: string;
          total_amount: number;
          installments: number;
          first_on: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["installment_plans"]["Insert"]>;
        Relationships: [];
      };
      transfers: {
        Row: {
          id: string;
          user_id: string;
          from_account_id: string;
          to_account_id: string;
          amount: number;
          occurred_on: string;
          description: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          from_account_id: string;
          to_account_id: string;
          amount: number;
          occurred_on?: string;
          description?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["transfers"]["Insert"]>;
        Relationships: [];
      };
      budgets: {
        Row: {
          id: string;
          user_id: string;
          category_id: string | null;
          period_start: string | null;
          amount: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          category_id?: string | null;
          period_start?: string | null;
          amount: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["budgets"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "budgets_category_id_fkey";
            columns: ["category_id"];
            isOneToOne: false;
            referencedRelation: "categories";
            referencedColumns: ["id"];
          },
        ];
      };
      habits: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          emoji: string;
          color: string;
          unit: string | null;
          target: number;
          steps: number[];
          goal: "at_least" | "at_most";
          days: number[];
          time_of_day: "any" | "morning" | "afternoon" | "night";
          position: number;
          is_archived: boolean;
          created_at: string;
        };
        Insert: {
          name: string;
          id?: string;
          user_id?: string;
          emoji?: string;
          color?: string;
          unit?: string | null;
          target?: number;
          steps?: number[];
          goal?: "at_least" | "at_most";
          days?: number[];
          time_of_day?: "any" | "morning" | "afternoon" | "night";
          position?: number;
          is_archived?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["habits"]["Insert"]>;
        Relationships: [];
      };
      habit_logs: {
        Row: {
          id: string;
          user_id: string;
          habit_id: string;
          day: string;
          amount: number;
          created_at: string;
        };
        Insert: {
          habit_id: string;
          amount: number;
          id?: string;
          user_id?: string;
          day?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["habit_logs"]["Insert"]>;
        Relationships: [];
      };
      habit_days: {
        Row: {
          habit_id: string;
          user_id: string;
          day: string;
          note: string | null;
          skipped: boolean;
          updated_at: string;
        };
        Insert: {
          habit_id: string;
          day: string;
          user_id?: string;
          note?: string | null;
          skipped?: boolean;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["habit_days"]["Insert"]>;
        Relationships: [];
      };
      daily_checkins: {
        Row: {
          user_id: string;
          day: string;
          mood: number | null;
          energy: number | null;
          note: string | null;
          updated_at: string;
        };
        Insert: {
          day: string;
          user_id?: string;
          mood?: number | null;
          energy?: number | null;
          note?: string | null;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["daily_checkins"]["Insert"]>;
        Relationships: [];
      };
      exercises: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          muscle: string;
          created_at: string;
        };
        Insert: {
          name: string;
          id?: string;
          user_id?: string;
          muscle?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["exercises"]["Insert"]>;
        Relationships: [];
      };
      routines: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          days: number[];
          color: string;
          position: number;
          created_at: string;
        };
        Insert: {
          name: string;
          id?: string;
          user_id?: string;
          days?: number[];
          color?: string;
          position?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["routines"]["Insert"]>;
        Relationships: [];
      };
      routine_exercises: {
        Row: {
          id: string;
          user_id: string;
          routine_id: string;
          exercise_id: string;
          position: number;
          target_sets: number;
          target_reps: number;
          created_at: string;
        };
        Insert: {
          routine_id: string;
          exercise_id: string;
          id?: string;
          user_id?: string;
          position?: number;
          target_sets?: number;
          target_reps?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["routine_exercises"]["Insert"]>;
        Relationships: [];
      };
      workouts: {
        Row: {
          id: string;
          user_id: string;
          day: string;
          routine_id: string | null;
          name: string;
          notes: string | null;
          started_at: string;
          finished_at: string | null;
          created_at: string;
        };
        Insert: {
          name: string;
          id?: string;
          user_id?: string;
          day?: string;
          routine_id?: string | null;
          notes?: string | null;
          started_at?: string;
          finished_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["workouts"]["Insert"]>;
        Relationships: [];
      };
      workout_sets: {
        Row: {
          id: string;
          user_id: string;
          workout_id: string;
          exercise_id: string;
          weight: number;
          reps: number;
          is_warmup: boolean;
          created_at: string;
        };
        Insert: {
          workout_id: string;
          exercise_id: string;
          reps: number;
          id?: string;
          user_id?: string;
          weight?: number;
          is_warmup?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["workout_sets"]["Insert"]>;
        Relationships: [];
      };
      body_weights: {
        Row: {
          user_id: string;
          day: string;
          weight: number;
          created_at: string;
        };
        Insert: {
          day: string;
          weight: number;
          user_id?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["body_weights"]["Insert"]>;
        Relationships: [];
      };
      nutrition_goals: {
        Row: {
          user_id: string;
          kcal: number;
          protein_g: number;
          carbs_g: number;
          fat_g: number;
          updated_at: string;
        };
        Insert: {
          user_id?: string;
          kcal?: number;
          protein_g?: number;
          carbs_g?: number;
          fat_g?: number;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["nutrition_goals"]["Insert"]>;
        Relationships: [];
      };
      foods: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          serving: string;
          kcal: number;
          protein: number;
          carbs: number;
          fat: number;
          created_at: string;
        };
        Insert: {
          name: string;
          id?: string;
          user_id?: string;
          serving?: string;
          kcal?: number;
          protein?: number;
          carbs?: number;
          fat?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["foods"]["Insert"]>;
        Relationships: [];
      };
      meal_entries: {
        Row: {
          id: string;
          user_id: string;
          day: string;
          meal: "desayuno" | "almuerzo" | "merienda" | "cena" | "snack";
          name: string;
          serving: string | null;
          servings: number;
          kcal: number;
          protein: number;
          carbs: number;
          fat: number;
          created_at: string;
        };
        Insert: {
          meal: "desayuno" | "almuerzo" | "merienda" | "cena" | "snack";
          name: string;
          id?: string;
          user_id?: string;
          day?: string;
          serving?: string | null;
          servings?: number;
          kcal?: number;
          protein?: number;
          carbs?: number;
          fat?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["meal_entries"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      habit_totals: {
        Args: { p_from: string; p_to: string };
        Returns: { habit_id: string; day: string; total: number }[];
      };
      cycle_rule_totals: {
        Args: { p_from: string; p_to: string };
        Returns: {
          cycle_start: string;
          income: number;
          needs: number;
          wants: number;
          savings: number;
        }[];
      };
      category_spending: {
        Args: { p_from: string; p_to: string };
        Returns: { category_id: string; spent: number }[];
      };
      account_balances: {
        Args: Record<PropertyKey, never>;
        Returns: { account_id: string; balance: number }[];
      };
      pay_cycle_start: {
        Args: { p_date: string; p_payday: number };
        Returns: string;
      };
    };
    Enums: {
      transaction_kind: "income" | "expense";
      rule_bucket: "needs" | "wants" | "savings";
      account_type:
        | "cash"
        | "checking"
        | "savings"
        | "credit_card"
        | "debit_card"
        | "digital_wallet"
        | "investment";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];
