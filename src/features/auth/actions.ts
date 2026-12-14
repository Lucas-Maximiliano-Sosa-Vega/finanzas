"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export interface SignInState {
  error: string | null;
  email: string;
}

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Introduce tu email y contraseña.", email };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    // Mensaje genérico: no revelar si el email existe.
    return { error: "Credenciales incorrectas.", email };
  }

  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export interface SignUpState {
  error: string | null;
  message: string | null;
  email: string;
}

/** Crea una cuenta nueva: cada persona tiene sus propios datos (separados por RLS). */
export async function signUp(_prev: SignUpState, formData: FormData): Promise<SignUpState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const timezone = String(formData.get("timezone") ?? "");

  if (!email || !password) return { error: "Introduce tu email y una contraseña.", message: null, email };
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres.", message: null, email };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    return {
      error: error.message.toLowerCase().includes("signups not allowed")
        ? "El registro de cuentas nuevas está desactivado."
        : "No se pudo crear la cuenta. Revisa el email o prueba con otra contraseña.",
      message: null,
      email,
    };
  }

  // Sin sesión: Supabase pide confirmar el email primero.
  if (!data.session) {
    return { error: null, message: "Te enviamos un correo para confirmar tu cuenta. Después entra con tu email.", email };
  }

  // Zona horaria del dispositivo para que "hoy" sea tu día real.
  if (data.user && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+)*$/.test(timezone)) {
    await supabase.from("profiles").update({ timezone }).eq("id", data.user.id);
  }
  redirect("/");
}
